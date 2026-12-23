from typing import cast
from psycopg import Cursor
import os
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from datetime import datetime, timedelta, timezone
from typing import Optional, Any, cast

import jwt
import psycopg
from psycopg.rows import dict_row
from dotenv import load_dotenv
from pwdlib import PasswordHash

from fastapi import (
    FastAPI,
    Depends,
    HTTPException,
    UploadFile,
    File,
    Query
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from fastapi.responses import FileResponse, RedirectResponse
from pydantic import BaseModel, Field


# ==========================================
# CONFIGURATION
# ==========================================

load_dotenv(dotenv_path=Path(__file__).resolve().parent / ".env")

SECRET_KEY = os.getenv("JWT_SECRET_KEY")
ALGORITHM = os.getenv("JWT_ALGORITHM", "HS256")
TOKEN_EXPIRE = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "30"))

if not SECRET_KEY:
    raise RuntimeError("JWT_SECRET_KEY missing in .env")

BASE_DIR = Path(__file__).resolve().parent
UPLOAD_DIR = BASE_DIR / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

MAX_IMAGE_SIZE = 5 * 1024 * 1024
MAX_IMAGES_PER_UPLOAD = 5

ALLOWED_IMAGE_TYPES = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp"
}

VALID_STATUSES = [
    "Pending",
    "Approved",
    "In Progress",
    "Completed",
    "Rejected"
]

VALID_PRIORITIES = [
    "Low",
    "Medium",
    "High",
    "Critical"
]


def ensure_schema():
    try:
        with get_connection() as conn:
            with get_cursor(conn) as cur:
                cur.execute(
                    """
                    ALTER TABLE users
                    ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS report_status_history (
                        id SERIAL PRIMARY KEY,
                        report_id INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
                        previous_status VARCHAR(50),
                        new_status VARCHAR(50) NOT NULL,
                        changed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
                        remarks TEXT,
                        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                    )
                    """
                )
    except psycopg.Error as exc:
        print("Schema initialization warning:", exc)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    ensure_schema()
    yield


app = FastAPI(
    title="CityPulse API",
    description="Smart City Intelligence Backend",
    version="3.3",
    lifespan=lifespan
)

DEFAULT_CORS_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]

CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "").split(",")
    if origin.strip()
] or DEFAULT_CORS_ORIGINS

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)

password_hash = PasswordHash.recommended()
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/login")


# ==========================================
# DATABASE
# ==========================================

def get_connection():
    return psycopg.connect(
        host=os.getenv("DB_HOST", "127.0.0.1"),
        port=int(os.getenv("DB_PORT", "5432")),
        dbname=os.getenv("DB_NAME", "citypulse"),
        user=os.getenv("DB_USER", "postgres"),
        password=os.getenv("DB_PASSWORD", "")
    )


def get_cursor(conn):
    return conn.cursor(row_factory=dict_row)


# ==========================================
# MODELS
# ==========================================

class SignupRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    email: str
    password: str = Field(min_length=8, max_length=128)


class ReportCreate(BaseModel):
    title: str = Field(min_length=3, max_length=150)
    description: str = Field(min_length=5)
    category_id: int
    location: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    priority: str = "Medium"


class ReportUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=3, max_length=150)
    description: Optional[str] = Field(default=None, min_length=5)
    category_id: Optional[int] = None
    location: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    priority: Optional[str] = None


class UserRoleUpdate(BaseModel):
    role: str


class UserActiveUpdate(BaseModel):
    is_active: bool


class ReportCommentCreate(BaseModel):
    comment: str = Field(min_length=1, max_length=1000)


class PasswordChange(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)


class ProfileUpdate(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    email: str


class ReportStatusUpdate(BaseModel):
    status: str
    note: Optional[str] = None
    remarks: Optional[str] = None


class NotificationPreferencesUpdate(BaseModel):
    in_app_enabled: bool
    status_updates_enabled: bool
    report_updates_enabled: bool


# ==========================================
# AUTHENTICATION
# ==========================================

def create_token(user_id: int) -> str:

    expiry = datetime.now(timezone.utc) + timedelta(
        minutes=TOKEN_EXPIRE
    )

    return jwt.encode(
        {
            "sub": str(user_id),
            "exp": expiry
        },
        SECRET_KEY,
        algorithm=ALGORITHM
    )


def get_current_user(token: str = Depends(oauth2_scheme)):

    try:
        payload = jwt.decode(
            token,
            SECRET_KEY,
            algorithms=[ALGORITHM]
        )

        user_id = int(payload["sub"])

    except Exception:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired token"
        )

    try:
        with get_connection() as conn:
            with get_cursor(conn) as cur:

                cur.execute(
                    """
                    SELECT id, full_name, email, role, is_active, created_at
                    FROM users
                    WHERE id = %s
                    """,
                    (user_id,)
                )

                user = cur.fetchone()

        if user is None:
            raise HTTPException(
                status_code=401,
                detail="User not found"
            )

        if not user.get("is_active", True):
            raise HTTPException(
                status_code=403,
                detail="Your account has been deactivated. Contact an administrator."
            )

        return user

    except HTTPException:
        raise

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Database error"
        )


def require_admin(user=Depends(get_current_user)):

    if user["role"] not in ["admin", "super_admin"]:
        raise HTTPException(
            status_code=403,
            detail="Admin access required"
        )

    return user


def require_super_admin(user=Depends(get_current_user)):

    if user["role"] != "super_admin":
        raise HTTPException(
            status_code=403,
            detail="Super Admin access required"
        )

    return user


# ==========================================
# HELPER FUNCTIONS
# ==========================================


def create_notification(
    cur: Any,
    user_id: int,
    title: str,
    message: str,
    report_id: Optional[int] = None,
    notification_type: str = "general"
):

    cur.execute(
        """
        SELECT
            in_app_enabled,
            status_updates_enabled,
            report_updates_enabled
        FROM notification_preferences
        WHERE user_id = %s
        """,
        (user_id,)
    )

    preferences = cur.fetchone()

    if preferences is None:
        in_app_enabled = True
        status_updates_enabled = True
        report_updates_enabled = True
    else:
        in_app_enabled = preferences["in_app_enabled"]
        status_updates_enabled = preferences["status_updates_enabled"]
        report_updates_enabled = preferences["report_updates_enabled"]

    if not in_app_enabled:
        return

    if notification_type == "status_update" and not status_updates_enabled:
        return

    if notification_type == "report_update" and not report_updates_enabled:
        return

    cur.execute(
        """
        INSERT INTO notifications
        (user_id, report_id, title, message)
        VALUES (%s, %s, %s, %s)
        """,
        (user_id, report_id, title, message)
    )


def validate_coordinates(latitude: Optional[float], longitude: Optional[float]):
    if latitude is not None and not (-90.0 <= latitude <= 90.0):
        raise HTTPException(
            status_code=400,
            detail="Latitude must be between -90 and 90"
        )
    if longitude is not None and not (-180.0 <= longitude <= 180.0):
        raise HTTPException(
            status_code=400,
            detail="Longitude must be between -180 and 180"
        )


def get_report_or_404(cur: Any, report_id: int):

    cur.execute(
        "SELECT * FROM reports WHERE id = %s",
        (report_id,)
    )

    report = cur.fetchone()

    if report is None:
        raise HTTPException(
            status_code=404,
            detail="Report not found"
        )

    return report


def can_view_report(user: Any, report: Any) -> bool:

    return (
        user["role"] in ["admin", "super_admin"]
        or int(report["user_id"]) == int(user["id"])
    )


def attach_report_images(cur: Any, reports: list) -> list:

    result = []

    for report in reports:

        report_data = dict(report)

        cur.execute(
            """
            SELECT id, image_url, image_type, uploaded_by, created_at
            FROM report_images
            WHERE report_id = %s
            ORDER BY created_at
            """,
            (report_data["id"],)
        )

        report_data["images"] = cur.fetchall()
        result.append(report_data)

    return result



# ==========================================
# BASIC ROUTES
# ==========================================

@app.get("/")
def home():

    # Base URL par poora Swagger UI (saare endpoints) dikhaye.
    return RedirectResponse(url="/docs")


@app.get("/health")
def health():

    return {
        "status": "Healthy"
    }


@app.get("/db-check")
def db_check():

    try:
        with get_connection() as conn:
            with get_cursor(conn) as cur:

                cur.execute(
                    "SELECT current_database() AS database"
                )

                return cur.fetchone()

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Database connection failed"
        )


# ==========================================
# CATEGORIES
# ==========================================

@app.get("/categories")
def get_categories():

    try:
        with get_connection() as conn:
            with get_cursor(conn) as cur:

                cur.execute(
                    """
                    SELECT id, name, description
                    FROM categories
                    ORDER BY id
                    """
                )

                return cur.fetchall()

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Categories loading failed"
        )


# ==========================================
# SIGNUP
# ==========================================

@app.post("/signup")
def signup(data: SignupRequest):

    full_name = data.full_name.strip()
    email = data.email.strip().lower()

    if "@" not in email:
        raise HTTPException(
            status_code=400,
            detail="Invalid email"
        )

    try:
        with get_connection() as conn:
            with get_cursor(conn) as cur:

                cur.execute(
                    """
                    INSERT INTO users
                    (full_name, email, password, role)
                    VALUES (%s, %s, %s, 'citizen')
                    RETURNING id, full_name, email, role, is_active, created_at
                    """,
                    (
                        full_name,
                        email,
                        password_hash.hash(data.password)
                    )
                )

                user = cur.fetchone()

        return {
            "message": "Account created successfully",
            "user": user
        }

    except psycopg.errors.UniqueViolation:
        raise HTTPException(
            status_code=409,
            detail="Email already registered"
        )

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Signup failed"
        )


# ==========================================
# LOGIN
# ==========================================

@app.post("/login")
def login(form: OAuth2PasswordRequestForm = Depends()):

    try:
        with get_connection() as conn:
            with get_cursor(conn) as cur:

                cur.execute(
                    """
                    SELECT id, full_name, email, password, role, is_active, created_at
                    FROM users
                    WHERE email = %s
                    """,
                    (form.username.strip().lower(),)
                )

                user = cur.fetchone()

        if user is None:
            raise HTTPException(
                status_code=401,
                detail="Incorrect email or password"
            )

        if not password_hash.verify(
            form.password,
            user["password"]
        ):
            raise HTTPException(
                status_code=401,
                detail="Incorrect email or password"
            )

        if not user.get("is_active", True):
            raise HTTPException(
                status_code=403,
                detail="Your account has been deactivated. Contact an administrator."
            )

        token = create_token(user["id"])

        user_data = {
            "id": user["id"],
            "full_name": user["full_name"],
            "email": user["email"],
            "role": user["role"],
            "is_active": user.get("is_active", True),
            "created_at": user["created_at"]
        }

        return {
            "access_token": token,
            "token_type": "bearer",
            "user": user_data
        }

    except HTTPException:
        raise

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Login failed"
        )


# ==========================================
# PROFILE
# ==========================================

@app.get("/me")
def me(user=Depends(get_current_user)):

    return user


@app.put("/me")
def update_profile(
    data: ProfileUpdate,
    user=Depends(get_current_user)
):

    full_name = data.full_name.strip()
    email = data.email.strip().lower()

    if "@" not in email:
        raise HTTPException(
            status_code=400,
            detail="Invalid email"
        )

    try:
        with get_connection() as conn:
            with get_cursor(conn) as cur:

                cur.execute(
                    """
                    UPDATE users
                    SET full_name = %s, email = %s
                    WHERE id = %s
                    RETURNING id, full_name, email, role, is_active, created_at
                    """,
                    (full_name, email, user["id"])
                )

                updated = cur.fetchone()

        return {
            "message": "Profile updated successfully",
            "user": updated
        }

    except psycopg.errors.UniqueViolation:
        raise HTTPException(
            status_code=409,
            detail="Email already in use"
        )

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Profile update failed"
        )


# ==========================================
# CHANGE PASSWORD
# ==========================================

@app.put("/change-password")
def change_password(
    data: PasswordChange,
    user=Depends(get_current_user)
):

    try:
        with get_connection() as conn:
            with get_cursor(conn) as cur:

                cur.execute(
                    "SELECT password FROM users WHERE id = %s",
                    (user["id"],)
                )

                account = cur.fetchone()

                if account is None:
                    raise HTTPException(
                        status_code=404,
                        detail="User account not found"
                    )

                if not password_hash.verify(
                    data.current_password,
                    account["password"]
                ):
                    raise HTTPException(
                        status_code=400,
                        detail="Current password is incorrect"
                    )

                if data.current_password == data.new_password:
                    raise HTTPException(
                        status_code=400,
                        detail="New password must be different"
                    )

                cur.execute(
                    """
                    UPDATE users
                    SET password = %s
                    WHERE id = %s
                    """,
                    (
                        password_hash.hash(data.new_password),
                        user["id"]
                    )
                )

        return {
            "message": "Password updated successfully"
        }

    except HTTPException:
        raise

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Password update failed"
        )


# ==========================================
# GET REPORTS
# ==========================================

@app.get("/reports")
def get_reports(user=Depends(get_current_user)):

    try:
        with get_connection() as conn:
            with get_cursor(conn) as cur:

                if user["role"] in ["admin", "super_admin"]:

                    cur.execute(
                        """
                        SELECT
                            r.*,
                            c.name AS category_name,
                            u.full_name AS reporter_name,
                            u.email AS reporter_email
                        FROM reports r
                        LEFT JOIN categories c ON r.category_id = c.id
                        LEFT JOIN users u ON r.user_id = u.id
                        ORDER BY r.created_at DESC
                        """
                    )

                else:

                    cur.execute(
                        """
                        SELECT
                            r.*,
                            c.name AS category_name,
                            u.full_name AS reporter_name
                        FROM reports r
                        LEFT JOIN categories c ON r.category_id = c.id
                        LEFT JOIN users u ON r.user_id = u.id
                        WHERE r.user_id = %s
                        ORDER BY r.created_at DESC
                        """,
                        (user["id"],)
                    )

                reports = cur.fetchall()

                return attach_report_images(cur, reports)

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Reports loading failed"
        )


# ==========================================
# CREATE REPORT
# ==========================================

@app.post("/reports", status_code=201)
def create_report(
    data: ReportCreate,
    user=Depends(get_current_user)
):

    if data.priority not in VALID_PRIORITIES:
        raise HTTPException(
            status_code=400,
            detail="Invalid priority"
        )

    validate_coordinates(data.latitude, data.longitude)

    try:
        with get_connection() as conn:
            with get_cursor(conn) as cur:

                cur.execute(
                    """
                    INSERT INTO reports (
                        title, description, category_id, user_id,
                        location, latitude, longitude, status, priority
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s, 'Pending', %s)
                    RETURNING *
                    """,
                    (
                        data.title.strip(),
                        data.description.strip(),
                        data.category_id,
                        user["id"],
                        data.location.strip() if data.location else None,
                        data.latitude,
                        data.longitude,
                        data.priority
                    )
                )

                report = cast(dict[str, Any], cur.fetchone())

                cur.execute(
                    """
                    INSERT INTO report_status_history
                    (report_id, previous_status, new_status, changed_by, remarks)
                    VALUES (%s, %s, %s, %s, %s)
                    """,
                    (
                        report["id"],
                        None,
                        "Pending",
                        user["id"],
                        "Report submitted"
                    )
                )

        return {
            "message": "Report created successfully",
            "report": report
        }

    except psycopg.errors.ForeignKeyViolation:
        raise HTTPException(
            status_code=400,
            detail="Invalid category"
        )

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Report creation failed"
        )


# ==========================================
# UPDATE REPORT
# ==========================================

@app.put("/reports/{report_id}")
def update_report(
    report_id: int,
    data: ReportUpdate,
    user=Depends(get_current_user)
):

    updates = data.model_dump(exclude_unset=True)

    allowed_fields = [
        "title",
        "description",
        "category_id",
        "location",
        "latitude",
        "longitude",
        "priority"
    ]

    updates = {
        key: value
        for key, value in updates.items()
        if key in allowed_fields
    }

    if not updates:
        raise HTTPException(
            status_code=400,
            detail="No valid update data provided"
        )

    if "priority" in updates:
        if updates["priority"] not in VALID_PRIORITIES:
            raise HTTPException(
                status_code=400,
                detail="Invalid priority"
            )

    if "title" in updates and updates["title"] is not None:
        updates["title"] = updates["title"].strip()
    if "description" in updates and updates["description"] is not None:
        updates["description"] = updates["description"].strip()
    if "location" in updates and updates["location"] is not None:
        updates["location"] = updates["location"].strip() or None

    validate_coordinates(updates.get("latitude"), updates.get("longitude"))

    try:
        with get_connection() as conn:
            with get_cursor(conn) as cur:

                report = get_report_or_404(cur, report_id)

                is_admin = user["role"] in ["admin", "super_admin"]
                is_owner = int(report["user_id"]) == int(user["id"])

                if not is_admin and not is_owner:
                    raise HTTPException(
                        status_code=403,
                        detail="You cannot edit another user's report"
                    )

                if not is_admin and report["status"] != "Pending":
                    raise HTTPException(
                        status_code=403,
                        detail="Only pending reports can be edited"
                    )

                assignments = ", ".join(
                    f"{field} = %s"
                    for field in updates
                )

                query = f"""
                    UPDATE reports
                    SET {assignments},
                        updated_at = CURRENT_TIMESTAMP
                    WHERE id = %s
                    RETURNING *
                """

                values = list(updates.values())
                values.append(report_id)

                cur.execute(cast(Any, query), values)
                updated_report = cur.fetchone()

                if is_admin and not is_owner:
                    create_notification(
                        cur,
                        report["user_id"],
                        "Report details updated",
                        'Your report "{updated_report["title"]}" was updated by {user["full_name"]}.',
                        report_id,
                        notification_type="report_update"
                    )

        return {
            "message": "Report updated successfully",
            "report": updated_report
        }

    except HTTPException:
        raise

    except psycopg.errors.ForeignKeyViolation:
        raise HTTPException(
            status_code=400,
            detail="Invalid category"
        )

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Report update failed"
        )


# ==========================================
# DELETE REPORT
# ==========================================

@app.delete("/reports/{report_id}")
def delete_report(
    report_id: int,
    user=Depends(get_current_user)
):

    try:
        with get_connection() as conn:
            with get_cursor(conn) as cur:

                report = get_report_or_404(cur, report_id)

                is_admin = user["role"] in ["admin", "super_admin"]
                is_owner = int(report["user_id"]) == int(user["id"])

                if not is_admin and not is_owner:
                    raise HTTPException(
                        status_code=403,
                        detail="You cannot delete another user's report"
                    )

                if not is_admin and report["status"] != "Pending":
                    raise HTTPException(
                        status_code=403,
                        detail="Only pending reports can be deleted"
                    )

                cur.execute(
                    "SELECT image_url FROM report_images WHERE report_id = %s",
                    (report_id,)
                )
                image_rows = cur.fetchall()

                cur.execute(
                    "DELETE FROM reports WHERE id = %s",
                    (report_id,)
                )

        for row in image_rows:
            filename = Path(row["image_url"]).name
            if filename:
                (UPLOAD_DIR / filename).unlink(missing_ok=True)

        return {
            "message": "Report deleted successfully",
            "id": report_id
        }

    except HTTPException:
        raise

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Report deletion failed"
        )


# ==========================================
# REPORT STATUS WORKFLOW
# ==========================================

@app.put("/reports/{report_id}/status")
def update_report_status(
    report_id: int,
    data: ReportStatusUpdate,
    admin=Depends(require_admin)
):

    new_status = data.status.strip()

    if new_status not in VALID_STATUSES:
        raise HTTPException(
            status_code=400,
            detail="Invalid report status"
        )

    transitions = {
        "Pending": ["Approved", "Rejected"],
        "Approved": ["In Progress", "Rejected"],
        "In Progress": ["Completed", "Rejected"],
        "Completed": [],
        "Rejected": []
    }

    remarks_text = (data.remarks or data.note or "").strip() or None

    try:
        with get_connection() as conn:
            with get_cursor(conn) as cur:

                report = get_report_or_404(cur, report_id)
                old_status = report["status"]

                if old_status == "Resolved":
                    old_status = "Completed"

                if old_status == new_status:
                    return {
                        "message": "Report already has this status",
                        "report": report
                    }

                if new_status not in transitions.get(old_status, []):
                    raise HTTPException(
                        status_code=400,
                        detail=f"Invalid status transition from {old_status} to {new_status}"
                    )

                # Completion proof is required before completion.
                if new_status == "Completed":

                    cur.execute(
                        """
                        SELECT id
                        FROM report_images
                        WHERE report_id = %s
                        AND image_type = 'completion'
                        LIMIT 1
                        """,
                        (report_id,)
                    )

                    proof = cur.fetchone()

                    if proof is None:
                        raise HTTPException(
                            status_code=400,
                            detail="Upload completion proof before completing this report"
                        )

                cur.execute(
                    """
                    UPDATE reports
                    SET status = %s,
                        updated_at = CURRENT_TIMESTAMP
                    WHERE id = %s
                    RETURNING *
                    """,
                    (new_status, report_id)
                )

                updated_report = cur.fetchone()

                cur.execute(
                    """
                    INSERT INTO report_status_history
                    (report_id, previous_status, new_status, changed_by, remarks)
                    VALUES (%s, %s, %s, %s, %s)
                    """,
                    (
                        report_id,
                        old_status,
                        new_status,
                        admin["id"],
                        remarks_text
                    )
                )

                message = (
                    f'Your report "{report["title"]}" '
                    f'status changed from {old_status} to {new_status}.'
                )

                if remarks_text:
                    message += f" Remarks: {remarks_text}"

                create_notification(
                    cur,
                    report["user_id"],
                    f"Status updated: {new_status}",
                    message,
                    report_id,
                    notification_type="status_update"
                )

        return {
            "message": "Report status updated",
            "report": updated_report
        }

    except HTTPException:
        raise

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Report status update failed"
        )


# ==========================================
# UPLOAD REPORT IMAGES
# ==========================================

@app.post("/reports/{report_id}/images", status_code=201)
async def upload_report_images(
    report_id: int,
    files: list[UploadFile] = File(...),
    image_type: str = Query(default="issue"),
    user=Depends(get_current_user)
):

    if image_type not in ["issue", "completion"]:
        raise HTTPException(
            status_code=400,
            detail="image_type must be issue or completion"
        )

    if not files or len(files) > MAX_IMAGES_PER_UPLOAD:
        raise HTTPException(
            status_code=400,
            detail=f"Upload between 1 and {MAX_IMAGES_PER_UPLOAD} images"
        )

    if image_type == "completion":
        if user["role"] not in ["admin", "super_admin"]:
            raise HTTPException(
                status_code=403,
                detail="Only admins can upload completion proof"
            )

    saved_files = []

    try:
        with get_connection() as conn:
            with get_cursor(conn) as cur:

                report = get_report_or_404(cur, report_id)

                if not can_view_report(user, report):
                    raise HTTPException(
                        status_code=403,
                        detail="You cannot access this report"
                    )

                if image_type == "issue":

                    if user["role"] not in ["admin", "super_admin"]:
                        if report["status"] != "Pending":
                            raise HTTPException(
                                status_code=403,
                                detail="Issue images can only be added while Pending"
                            )

                else:

                    if report["status"] != "In Progress":
                        raise HTTPException(
                            status_code=400,
                            detail="Completion proof can only be uploaded while In Progress"
                        )

                for upload in files:

                    extension = Path(
                        upload.filename or ""
                    ).suffix.lower()

                    expected_type = ALLOWED_IMAGE_TYPES.get(extension)

                    if (
                        not expected_type
                        or upload.content_type != expected_type
                    ):
                        raise HTTPException(
                            status_code=400,
                            detail="Only JPG, JPEG, PNG and WEBP images are allowed"
                        )

                    content = await upload.read(MAX_IMAGE_SIZE + 1)

                    if len(content) > MAX_IMAGE_SIZE:
                        raise HTTPException(
                            status_code=413,
                            detail="Each image must be 5 MB or smaller"
                        )

                    if not content:
                        raise HTTPException(
                            status_code=400,
                            detail="Empty image file"
                        )

                    filename = f"{uuid.uuid4().hex}{extension}"

                    destination = UPLOAD_DIR / filename
                    destination.write_bytes(content)
                    saved_files.append(destination)

                    image_url = f"/report-images/{filename}"

                    cur.execute(
                        """
                        INSERT INTO report_images
                        (report_id, uploaded_by, image_url, image_type)
                        VALUES (%s, %s, %s, %s)
                        """,
                        (
                            report_id,
                            user["id"],
                            image_url,
                            image_type
                        )
                    )

                cur.execute(
                    """
                    SELECT id, image_url, image_type, created_at
                    FROM report_images
                    WHERE report_id = %s
                    ORDER BY id
                    """,
                    (report_id,)
                )

                images = cur.fetchall()

        return {
            "message": "Images uploaded successfully",
            "images": images
        }

    except HTTPException:
        for path in saved_files:
            path.unlink(missing_ok=True)
        raise

    except Exception:
        for path in saved_files:
            path.unlink(missing_ok=True)

        raise HTTPException(
            status_code=500,
            detail="Image upload failed"
        )


# ==========================================
# VIEW REPORT IMAGE
# ==========================================

@app.get("/report-images/{filename}")
def get_report_image(
    filename: str,
    user=Depends(get_current_user)
):

    if Path(filename).name != filename:
        raise HTTPException(
            status_code=400,
            detail="Invalid image name"
        )

    try:
        with get_connection() as conn:
            with get_cursor(conn) as cur:

                cur.execute(
                    """
                    SELECT ri.image_url, r.user_id
                    FROM report_images ri
                    JOIN reports r ON r.id = ri.report_id
                    WHERE ri.image_url = %s
                    """,
                    (f"/report-images/{filename}",)
                )

                record = cur.fetchone()

        if record is None:
            raise HTTPException(
                status_code=404,
                detail="Image not found"
            )

        if user["role"] not in ["admin", "super_admin"]:

            if int(record["user_id"]) != int(user["id"]):
                raise HTTPException(
                    status_code=403,
                    detail="You cannot view this image"
                )

        path = UPLOAD_DIR / filename

        if not path.is_file():
            raise HTTPException(
                status_code=404,
                detail="Image file missing"
            )

        return FileResponse(path)

    except HTTPException:
        raise

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Image loading failed"
        )


# ==========================================
# ADMIN USERS SEARCH AND FILTER
# ==========================================

@app.get("/admin/users")
def get_all_users(
    search: Optional[str] = Query(default=None, max_length=100),
    role: Optional[str] = Query(default=None),
    active: Optional[str] = Query(default=None),
    admin=Depends(require_admin)
):

    allowed_roles = ["citizen", "admin", "super_admin"]

    if role and role not in allowed_roles:
        raise HTTPException(
            status_code=400,
            detail="Invalid role filter"
        )

    if active and active not in ["active", "inactive"]:
        raise HTTPException(
            status_code=400,
            detail="Invalid active filter"
        )

    query = """
        SELECT
            u.id,
            u.full_name,
            u.email,
            u.role,
            u.is_active,
            u.created_at,
            COUNT(r.id)::INTEGER AS report_count
        FROM users u
        LEFT JOIN reports r ON r.user_id = u.id
        WHERE TRUE
    """

    params: list[Any] = []

    if search and search.strip():

        query += """
            AND (
                u.full_name ILIKE %s
                OR u.email ILIKE %s
            )
        """

        pattern = "%" + search.strip() + "%"
        params.extend([pattern, pattern])

    if role:
        query += " AND u.role = %s"
        params.append(role)

    if active == "active":
        query += " AND u.is_active = TRUE"
    elif active == "inactive":
        query += " AND u.is_active = FALSE"

    query += " GROUP BY u.id ORDER BY u.id DESC"

    try:
        with get_connection() as conn:
            with get_cursor(conn) as cur:

                cur.execute(cast(Any, query), params)

                return cur.fetchall()

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Users loading failed"
        )


# ==========================================
# USER REPORTS
# ==========================================

@app.get("/admin/users/{user_id}/reports")
def get_user_reports(
    user_id: int,
    admin=Depends(require_admin)
):

    try:
        with get_connection() as conn:
            with get_cursor(conn) as cur:

                cur.execute(
                    "SELECT id FROM users WHERE id = %s",
                    (user_id,)
                )

                target_user = cur.fetchone()

                if target_user is None:
                    raise HTTPException(
                        status_code=404,
                        detail="User not found"
                    )

                cur.execute(
                    """
                    SELECT
                        r.*,
                        c.name AS category_name,
                        u.full_name AS reporter_name
                    FROM reports r
                    LEFT JOIN categories c ON r.category_id = c.id
                    LEFT JOIN users u ON r.user_id = u.id
                    WHERE r.user_id = %s
                    ORDER BY r.created_at DESC
                    """,
                    (user_id,)
                )

                reports = cur.fetchall()

                return attach_report_images(cur, reports)

    except HTTPException:
        raise

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="User reports loading failed"
        )


# ==========================================
# CHANGE USER ROLE
# ==========================================

@app.put("/admin/users/{user_id}/role")
def update_user_role(
    user_id: int,
    data: UserRoleUpdate,
    super_admin=Depends(require_super_admin)
):

    new_role = data.role.strip().lower()

    if new_role not in ["citizen", "admin"]:
        raise HTTPException(
            status_code=400,
            detail="Role must be citizen or admin"
        )

    if int(super_admin["id"]) == user_id:
        raise HTTPException(
            status_code=400,
            detail="You cannot change your own role"
        )

    try:
        with get_connection() as conn:
            with get_cursor(conn) as cur:

                cur.execute(
                    "SELECT id, role FROM users WHERE id = %s",
                    (user_id,)
                )

                target_user = cur.fetchone()

                if target_user is None:
                    raise HTTPException(
                        status_code=404,
                        detail="User not found"
                    )

                if target_user["role"] == "super_admin":
                    raise HTTPException(
                        status_code=403,
                        detail="Super Admin role cannot be changed"
                    )

                cur.execute(
                    """
                    UPDATE users
                    SET role = %s
                    WHERE id = %s
                    RETURNING id, full_name, email, role, is_active, created_at
                    """,
                    (new_role, user_id)
                )

                updated_user = cur.fetchone()

        return {
            "message": "User role updated successfully",
            "user": updated_user
        }

    except HTTPException:
        raise

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="User role update failed"
        )


# ==========================================
# ACTIVATE / DEACTIVATE USER
# ==========================================

@app.put("/admin/users/{user_id}/status")
def update_user_active_status(
    user_id: int,
    data: UserActiveUpdate,
    admin=Depends(require_admin)
):

    if int(admin["id"]) == user_id:
        raise HTTPException(
            status_code=400,
            detail="You cannot deactivate your own account"
        )

    try:
        with get_connection() as conn:
            with get_cursor(conn) as cur:

                cur.execute(
                    "SELECT id, role, is_active FROM users WHERE id = %s",
                    (user_id,)
                )

                target_user = cur.fetchone()

                if target_user is None:
                    raise HTTPException(
                        status_code=404,
                        detail="User not found"
                    )

                if target_user["role"] == "super_admin":
                    raise HTTPException(
                        status_code=403,
                        detail="Super Admin account status cannot be changed"
                    )

                if (
                    target_user["role"] == "admin"
                    and admin["role"] != "super_admin"
                ):
                    raise HTTPException(
                        status_code=403,
                        detail="Only Super Admin can change an admin account status"
                    )

                cur.execute(
                    """
                    UPDATE users
                    SET is_active = %s
                    WHERE id = %s
                    RETURNING id, full_name, email, role, is_active, created_at
                    """,
                    (data.is_active, user_id)
                )

                updated_user = cur.fetchone()

        status_label = "activated" if data.is_active else "deactivated"
        return {
            "message": f"User account {status_label} successfully",
            "user": updated_user
        }

    except HTTPException:
        raise

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="User status update failed"
        )


# ==========================================
# NOTIFICATIONS
# ==========================================

@app.get("/notifications")
def get_notifications(
    unread_only: bool = False,
    user=Depends(get_current_user)
):

    try:
        with get_connection() as conn:
            with get_cursor(conn) as cur:

                query = """
                    SELECT
                        id, user_id, report_id, title,
                        message, is_read, created_at
                    FROM notifications
                    WHERE user_id = %s
                """

                params = [user["id"]]

                if unread_only:
                    query += " AND is_read = FALSE"

                query += " ORDER BY created_at DESC"

                cur.execute(query, params)

                notifications = cur.fetchall()

                cur.execute(
                    """
                    SELECT COUNT(*) AS unread_count
                    FROM notifications
                    WHERE user_id = %s
                    AND is_read = FALSE
                    """,
                    (user["id"],)
                )

                count_result = cur.fetchone()

                unread_count = (
                    count_result["unread_count"]
                    if count_result else 0
                )

        return {
            "notifications": notifications,
            "unread_count": unread_count
        }

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Notifications loading failed"
        )


# ==========================================
# MARK ONE NOTIFICATION AS READ
# ==========================================

@app.put("/notifications/{notification_id}/read")
def mark_notification_read(
    notification_id: int,
    user=Depends(get_current_user)
):

    try:
        with get_connection() as conn:
            with get_cursor(conn) as cur:

                cur.execute(
                    """
                    UPDATE notifications
                    SET is_read = TRUE
                    WHERE id = %s AND user_id = %s
                    RETURNING id, is_read
                    """,
                    (notification_id, user["id"])
                )

                updated = cur.fetchone()

                if updated is None:
                    raise HTTPException(
                        status_code=404,
                        detail="Notification not found"
                    )

        return {
            "message": "Notification marked as read",
            "notification": updated
        }

    except HTTPException:
        raise

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Notification update failed"
        )


# ==========================================
# MARK ALL NOTIFICATIONS AS READ
# ==========================================

@app.put("/notifications/read-all")
def mark_all_notifications_read(
    user=Depends(get_current_user)
):

    try:
        with get_connection() as conn:
            with get_cursor(conn) as cur:

                cur.execute(
                    """
                    UPDATE notifications
                    SET is_read = TRUE
                    WHERE user_id = %s
                    AND is_read = FALSE
                    """,
                    (user["id"],)
                )

                updated_count = cur.rowcount

        return {
            "message": "All notifications marked as read",
            "updated_count": updated_count
        }

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Notifications update failed"
        )
    # ==========================================
# NOTIFICATION PREFERENCES
# ==========================================

@app.get("/notification-preferences")
def get_notification_preferences(
    user=Depends(get_current_user)
):
    try:
        with get_connection() as conn:
            with get_cursor(conn) as cur:

                cur.execute(
                    """
                    INSERT INTO notification_preferences (user_id)
                    VALUES (%s)
                    ON CONFLICT (user_id) DO NOTHING
                    """,
                    (user["id"],)
                )

                cur.execute(
                    """
                    SELECT
                        in_app_enabled,
                        status_updates_enabled,
                        report_updates_enabled,
                        updated_at
                    FROM notification_preferences
                    WHERE user_id = %s
                    """,
                    (user["id"],)
                )

                preferences = cur.fetchone()

        return preferences

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Could not load notification preferences"
        )


@app.put("/notification-preferences")
def update_notification_preferences(
    
    
    data: NotificationPreferencesUpdate,
    user=Depends(get_current_user)
):
    try:
        with get_connection() as conn:
            with get_cursor(conn) as cur:

                cur.execute(
                    """
                    INSERT INTO notification_preferences (
                        user_id,
                        in_app_enabled,
                        status_updates_enabled,
                        report_updates_enabled,
                        updated_at
                    )
                    VALUES (%s, %s, %s, %s, CURRENT_TIMESTAMP)

                    ON CONFLICT (user_id)
                    DO UPDATE SET
                        in_app_enabled = EXCLUDED.in_app_enabled,
                        status_updates_enabled = EXCLUDED.status_updates_enabled,
                        report_updates_enabled = EXCLUDED.report_updates_enabled,
                        updated_at = CURRENT_TIMESTAMP

                    RETURNING
                        in_app_enabled,
                        status_updates_enabled,
                        report_updates_enabled,
                        updated_at
                    """,
                    (
                        user["id"],
                        data.in_app_enabled,
                        data.status_updates_enabled,
                        data.report_updates_enabled
                    )
                )

                preferences = cur.fetchone()

        return {
            "message": "Notification preferences saved",
            "preferences": preferences
        }

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Could not save notification preferences"
        )


# ==========================================
# REPORT STATUS HISTORY
# ==========================================

@app.get("/reports/{report_id}/history")
def get_report_history(
    report_id: int,
    user=Depends(get_current_user)
):

    try:
        with get_connection() as conn:
            with get_cursor(conn) as cur:

                report = get_report_or_404(cur, report_id)

                if not can_view_report(user, report):
                    raise HTTPException(
                        status_code=403,
                        detail="You cannot view history for this report"
                    )

                cur.execute(
                    """
                    SELECT
                        h.id,
                        h.report_id,
                        h.previous_status,
                        h.new_status,
                        h.changed_by,
                        h.remarks,
                        h.created_at,
                        u.full_name AS changed_by_name,
                        u.role AS changed_by_role
                    FROM report_status_history h
                    LEFT JOIN users u ON u.id = h.changed_by
                    WHERE h.report_id = %s
                    ORDER BY h.created_at DESC, h.id DESC
                    """,
                    (report_id,)
                )

                return cur.fetchall()

    except HTTPException:
        raise

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Could not load report status history"
        )


@app.get("/status-history")
def get_status_history(
    report_id: Optional[int] = Query(default=None),
    status: Optional[str] = Query(default=None),
    user=Depends(get_current_user)
):

    try:
        with get_connection() as conn:
            with get_cursor(conn) as cur:

                query = """
                    SELECT
                        h.id,
                        h.report_id,
                        h.previous_status,
                        h.new_status,
                        h.changed_by,
                        h.remarks,
                        h.created_at,
                        r.title AS report_title,
                        r.location AS report_location,
                        c.name AS category_name,
                        u.full_name AS changed_by_name,
                        u.role AS changed_by_role
                    FROM report_status_history h
                    JOIN reports r ON r.id = h.report_id
                    LEFT JOIN categories c ON c.id = r.category_id
                    LEFT JOIN users u ON u.id = h.changed_by
                    WHERE TRUE
                """

                params: list[Any] = []

                if user["role"] not in ["admin", "super_admin"]:
                    query += " AND r.user_id = %s"
                    params.append(user["id"])

                if report_id is not None:
                    query += " AND h.report_id = %s"
                    params.append(report_id)

                if status and status.strip():
                    query += " AND h.new_status = %s"
                    params.append(status.strip())

                query += " ORDER BY h.created_at DESC, h.id DESC"

                cur.execute(cast(Any, query), params)
                return cur.fetchall()

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Could not load status history"
        )


# ==========================================
# REPORT COMMENTS / UPDATES
# ==========================================

@app.get("/reports/{report_id}/comments")
def get_report_comments(
    report_id: int,
    user=Depends(get_current_user)
):

    try:
        with get_connection() as conn:
            with get_cursor(conn) as cur:

                report = get_report_or_404(cur, report_id)

                if not can_view_report(user, report):
                    raise HTTPException(
                        status_code=403,
                        detail="You cannot view comments for this report"
                    )

                cur.execute(
                    """
                    SELECT
                        cm.id,
                        cm.report_id,
                        cm.user_id,
                        cm.comment,
                        cm.created_at,
                        u.full_name AS author_name,
                        u.role AS author_role
                    FROM comments cm
                    LEFT JOIN users u ON u.id = cm.user_id
                    WHERE cm.report_id = %s
                    ORDER BY cm.created_at DESC, cm.id DESC
                    """,
                    (report_id,)
                )

                return cur.fetchall()

    except HTTPException:
        raise

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Could not load report comments"
        )


@app.post("/reports/{report_id}/comments", status_code=201)
def add_report_comment(
    report_id: int,
    data: ReportCommentCreate,
    user=Depends(get_current_user)
):

    text = data.comment.strip()
    if not text:
        raise HTTPException(
            status_code=400,
            detail="Comment cannot be empty"
        )

    try:
        with get_connection() as conn:
            with get_cursor(conn) as cur:

                report = get_report_or_404(cur, report_id)

                if not can_view_report(user, report):
                    raise HTTPException(
                        status_code=403,
                        detail="You cannot comment on this report"
                    )

                cur.execute(
                    """
                    INSERT INTO comments (report_id, user_id, comment)
                    VALUES (%s, %s, %s)
                    RETURNING id, report_id, user_id, comment, created_at
                    """,
                    (report_id, user["id"], text)
                )

                comment_row = cast(dict[str, Any], cur.fetchone())
                comment_row["author_name"] = user["full_name"]
                comment_row["author_role"] = user["role"]

                if int(report["user_id"]) != int(user["id"]):
                    create_notification(
                        cur,
                        report["user_id"],
                        "New update on your report",
                        f'{user["full_name"]} commented on "{report["title"]}": {text}',
                        report_id,
                        notification_type="report_update"
                    )

        return {
            "message": "Comment added successfully",
            "comment": comment_row
        }

    except HTTPException:
        raise

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Could not add comment"
        )


# ==========================================
# ADMIN ANALYTICS
# ==========================================

@app.get("/admin/analytics")
def get_admin_analytics(admin=Depends(require_admin)):

    try:
        with get_connection() as conn:
            with get_cursor(conn) as cur:

                cur.execute(
                    """
                    SELECT
                        COUNT(*)::INTEGER AS total_reports,
                        COUNT(*) FILTER (WHERE status = 'Pending')::INTEGER AS pending_reports,
                        COUNT(*) FILTER (WHERE status = 'Approved')::INTEGER AS approved_reports,
                        COUNT(*) FILTER (WHERE status = 'In Progress')::INTEGER AS in_progress_reports,
                        COUNT(*) FILTER (WHERE status IN ('Completed', 'Resolved'))::INTEGER AS completed_reports,
                        COUNT(*) FILTER (WHERE status = 'Rejected')::INTEGER AS rejected_reports
                    FROM reports
                    """
                )
                report_summary = cast(dict[str, Any], cur.fetchone())

                cur.execute(
                    """
                    SELECT
                        COUNT(*)::INTEGER AS total_users,
                        COUNT(*) FILTER (WHERE is_active = TRUE)::INTEGER AS active_users,
                        COUNT(*) FILTER (WHERE role = 'citizen')::INTEGER AS citizen_users,
                        COUNT(*) FILTER (WHERE role IN ('admin', 'super_admin'))::INTEGER AS admin_users
                    FROM users
                    """
                )
                user_summary = cast(dict[str, Any], cur.fetchone())

                cur.execute(
                    """
                    SELECT
                        CASE WHEN status = 'Resolved' THEN 'Completed' ELSE status END AS status,
                        COUNT(*)::INTEGER AS count
                    FROM reports
                    GROUP BY 1
                    ORDER BY count DESC
                    """
                )
                by_status = cur.fetchall()

                cur.execute(
                    """
                    SELECT
                        c.id AS category_id,
                        c.name AS category_name,
                        COUNT(r.id)::INTEGER AS count
                    FROM categories c
                    LEFT JOIN reports r ON r.category_id = c.id
                    GROUP BY c.id, c.name
                    ORDER BY count DESC, c.id ASC
                    """
                )
                by_category = cur.fetchall()

                cur.execute(
                    """
                    SELECT
                        COALESCE(priority, 'Medium') AS priority,
                        COUNT(*)::INTEGER AS count
                    FROM reports
                    GROUP BY COALESCE(priority, 'Medium')
                    ORDER BY count DESC
                    """
                )
                by_priority = cur.fetchall()

                cur.execute(
                    """
                    SELECT
                        TO_CHAR(DATE(created_at), 'YYYY-MM-DD') AS date,
                        COUNT(*)::INTEGER AS count
                    FROM reports
                    GROUP BY DATE(created_at)
                    ORDER BY DATE(created_at) ASC
                    """
                )
                over_time = cur.fetchall()

                cur.execute(
                    """
                    SELECT
                        COALESCE(NULLIF(TRIM(location), ''), 'Unspecified') AS area,
                        COUNT(*)::INTEGER AS total,
                        COUNT(*) FILTER (WHERE status = 'Pending')::INTEGER AS pending,
                        COUNT(*) FILTER (WHERE status = 'Approved')::INTEGER AS approved,
                        COUNT(*) FILTER (WHERE status = 'In Progress')::INTEGER AS in_progress,
                        COUNT(*) FILTER (WHERE status IN ('Completed', 'Resolved'))::INTEGER AS completed,
                        COUNT(*) FILTER (WHERE status = 'Rejected')::INTEGER AS rejected
                    FROM reports
                    GROUP BY COALESCE(NULLIF(TRIM(location), ''), 'Unspecified')
                    ORDER BY total DESC, area ASC
                    LIMIT 20
                    """
                )
                by_area = cur.fetchall()

        summary = {
            **report_summary,
            "resolved_reports": report_summary["completed_reports"],
            **user_summary,
        }

        return {
            "summary": summary,
            "by_status": by_status,
            "by_category": by_category,
            "by_priority": by_priority,
            "over_time": over_time,
            "by_area": by_area,
        }

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Could not load analytics"
        )

        
    