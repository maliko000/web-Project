import { useEffect, useState } from "react";
import { ImageOff, Loader2 } from "lucide-react";
import { API } from "../utils/api";

export function ProtectedImage({ image, token }) {
  const [imageUrl, setImageUrl] = useState("");
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    let objectUrl = "";
    let cancelled = false;

    async function loadImage() {
      setImageError(false);
      setImageUrl("");

      try {
        const response = await fetch(`${API}${image.image_url}`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        if (!response.ok) {
          throw new Error("Image could not be loaded");
        }

        const blob = await response.blob();
        objectUrl = URL.createObjectURL(blob);

        if (!cancelled) {
          setImageUrl(objectUrl);
        } else {
          URL.revokeObjectURL(objectUrl);
        }
      } catch {
        if (!cancelled) setImageError(true);
      }
    }

    if (image?.image_url && token) {
      loadImage();
    }

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [image?.image_url, token]);

  if (imageError) {
    return (
      <div className="image-error">
        <ImageOff size={18} />
        <span>Image unavailable</span>
      </div>
    );
  }

  if (!imageUrl) {
    return (
      <div className="image-loading">
        <Loader2 size={16} className="spin" />
        <span>Loading...</span>
      </div>
    );
  }

  return (
    <a
      className="report-image-link"
      href={imageUrl}
      target="_blank"
      rel="noreferrer"
      title="Open full image"
    >
      <img
        className="report-image"
        src={imageUrl}
        alt={
          image.image_type === "completion"
            ? "Completion proof"
            : "Issue picture"
        }
      />
    </a>
  );
}

export function ImageGallery({ images = [], token, imageType }) {
  const filteredImages = images.filter(
    (image) => !imageType || image.image_type === imageType
  );

  if (!filteredImages.length) {
    return <p className="muted-text">No pictures uploaded.</p>;
  }

  return (
    <div className="image-gallery">
      {filteredImages.map((image) => (
        <div className="image-gallery-item" key={image.id}>
          <ProtectedImage image={image} token={token} />
          <small>
            {image.image_type === "completion"
              ? "Completion proof"
              : "Issue picture"}
          </small>
        </div>
      ))}
    </div>
  );
}
