import React, { useState, useEffect } from "react";
import { FiImage, FiTrash2, FiUpload } from "react-icons/fi";
import { resolveImageUrl } from "../../../utils/resolveImageUrl";
import toast from "react-hot-toast";

const DEFAULT_COURSE_IMAGE = "https://placehold.co/640x360?text=Course";
const ALLOWED_IMAGE_TYPES = ["image/png", "image/jpeg", "image/jpg"];
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const CourseMediaForm = ({
    media,
    setMedia,
    existingImage,
    onRemoveExistingImage,
}) => {
    const [file, setFile] = useState(null);
    const [previewUrl, setPreviewUrl] = useState(null);

    // Load existing
    useEffect(() => {
        if (existingImage && !media) {
            setPreviewUrl(resolveImageUrl(existingImage, DEFAULT_COURSE_IMAGE));
        }
    }, [existingImage, media]);

    useEffect(() => {
        if (media) {
            setFile(media);
        }
    }, [media]);

    const setValidatedFile = (selectedFile) => {
        if (!selectedFile) return;

        if (!ALLOWED_IMAGE_TYPES.includes(selectedFile.type)) {
            toast.error("Course image must be a PNG or JPG file");
            return;
        }

        if (selectedFile.size > MAX_IMAGE_SIZE) {
            toast.error("Course image must be 5MB or smaller");
            return;
        }

        const preview = URL.createObjectURL(selectedFile);
        setFile(selectedFile);
        setMedia(selectedFile);
        setPreviewUrl(preview);
    };

    const handleFileChange = (e) => {
        const selectedFile = e.target.files[0];
        setValidatedFile(selectedFile);
        // Otherwise picking the same file again after removing it fires no change event.
        e.target.value = "";
    };

    const handleRemoveFile = () => {
        if (previewUrl && previewUrl.startsWith('blob:')) {
            URL.revokeObjectURL(previewUrl);
        }

        if (file) {
            setFile(null);
            setMedia(null);
            if (existingImage) {
                setPreviewUrl(resolveImageUrl(existingImage, DEFAULT_COURSE_IMAGE));
            } else {
                setPreviewUrl(null);
            }
            return;
        }

        onRemoveExistingImage?.();
        setFile(null);
        setMedia(null);
        setPreviewUrl(null);
    };

    const handleDrop = (e) => {
        e.preventDefault();
        const droppedFile = e.dataTransfer.files[0];
        setValidatedFile(droppedFile);
    };

    const handleDragOver = (e) => {
        e.preventDefault();
    };

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            if (previewUrl && previewUrl.startsWith('blob:')) {
                URL.revokeObjectURL(previewUrl);
            }
        };
    }, [previewUrl]);

    const hasImage = Boolean(file || previewUrl);

    return (
        <div onDrop={handleDrop} onDragOver={handleDragOver}>
            <p className="mb-1.5 text-sm font-medium text-slate-700">
                Course image <span className="text-rose-500">*</span>
            </p>
            <input
                id="file-upload"
                type="file"
                accept="image/png,image/jpeg,image/jpg"
                onChange={handleFileChange}
                className="peer sr-only"
            />

            {hasImage ? (
                <div className="max-w-xl overflow-hidden rounded-2xl border border-slate-200 peer-focus-visible:ring-2 peer-focus-visible:ring-orange-300">
                    <img
                        src={previewUrl}
                        alt="Course"
                        className="aspect-video w-full bg-slate-100 object-cover"
                        onError={(e) => {
                            if (e.target.src !== DEFAULT_COURSE_IMAGE) e.target.src = DEFAULT_COURSE_IMAGE;
                        }}
                    />
                    <div className="flex items-center gap-1 py-1 pl-3.5 pr-1.5 text-sm">
                        <span className="min-w-0 flex-1 truncate text-slate-600">
                            {file ? file.name : "Current image"}
                        </span>
                        <label
                            htmlFor="file-upload"
                            className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-xl px-3 font-semibold text-slate-700 transition hover:bg-slate-100"
                        >
                            <FiUpload size={14} /> Replace
                        </label>
                        <button
                            type="button"
                            onClick={handleRemoveFile}
                            className="inline-flex h-11 items-center gap-1.5 rounded-xl px-3 font-semibold text-rose-600 transition hover:bg-rose-50"
                        >
                            <FiTrash2 size={14} /> Remove
                        </button>
                    </div>
                </div>
            ) : (
                <label
                    htmlFor="file-upload"
                    className="flex cursor-pointer flex-col items-center rounded-2xl border-2 border-dashed border-slate-200 bg-[#fbf8f4] px-4 py-8 text-center transition hover:border-orange-300 peer-focus-visible:border-orange-400"
                >
                    <FiImage size={26} className="text-orange-500" />
                    <span className="mt-2 text-sm font-semibold text-slate-900">
                        Choose an image
                        <span className="hidden sm:inline"> or drop it here</span>
                    </span>
                    <span className="mt-0.5 text-xs text-slate-500">PNG or JPG, up to 5 MB</span>
                </label>
            )}
        </div>
    );
};

export default CourseMediaForm;
