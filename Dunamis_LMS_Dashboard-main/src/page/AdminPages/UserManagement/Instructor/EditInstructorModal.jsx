import React, { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FaCamera } from 'react-icons/fa';
import { DEFAULT_AVATAR, resolveImageUrl } from '../../../../utils/resolveImageUrl';
import ReactSelect from 'react-select';
import ProfileImageCropper from '../../../../components/ProfileImageCropper';
import InstructorPlacementFields from '../../../../components/org/InstructorPlacementFields';
import EmployeeUnitSelect from '../../../../components/org/EmployeeUnitSelect';
import {
    LANGUAGE_OPTIONS,
    LANGUAGE_SELECT_STYLES,
    toLanguageOptions,
} from '../../../../constants/languages';

const EditInstructorModal = ({ open, onClose, data, onSave, saving = false }) => {
    const fileInputRef = useRef(null);
    const [form, setForm] = useState(data || {});
    const [profilePictureFile, setProfilePictureFile] = useState(null);
    const [profilePicturePreview, setProfilePicturePreview] = useState("");
    const [pendingCropFile, setPendingCropFile] = useState(null);

    useEffect(() => {
        if (open) {
            setForm(data || {});
            setProfilePictureFile(null);
            setProfilePicturePreview("");
            setPendingCropFile(null);
        }
    }, [open, data]);

    useEffect(() => {
        return () => {
            if (profilePicturePreview) URL.revokeObjectURL(profilePicturePreview);
        };
    }, [profilePicturePreview]);

    const handleChange = (key, value) => {
        setForm(prev => ({ ...prev, [key]: value }));
    };

    const setEmployeeUnit = useCallback((employeeUnit) => setForm(prev => ({ ...prev, employeeUnit })), []);

    const handleProfilePictureChange = (event) => {
        const file = event.target.files?.[0];
        if (!file) return;

        if (!file.type.startsWith("image/")) {
            toast.error("Please select a valid image file");
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            toast.error("Image size must be less than 5MB");
            return;
        }

        setPendingCropFile(file);
    };

    const handleCropApply = (croppedFile, previewUrl) => {
        if (profilePicturePreview?.startsWith('blob:')) URL.revokeObjectURL(profilePicturePreview);
        setProfilePictureFile(croppedFile);
        setProfilePicturePreview(previewUrl);
        setPendingCropFile(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const handleCropCancel = () => {
        setPendingCropFile(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const handleSubmit = () => {
        if (saving) return;
        onSave({ ...form, profilePictureFile });
    };

    if (!open) return null;

    const currentPicture = profilePicturePreview || resolveImageUrl(form.profilePicture, DEFAULT_AVATAR);

    return (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black bg-opacity-30 px-3 py-4 sm:items-center sm:px-4 motion-safe:animate-fade-in">
            <div className="relative my-auto max-h-[calc(100vh-2rem)] w-full max-w-2xl overflow-y-auto rounded-lg bg-white p-4 shadow-xl sm:p-6 motion-safe:animate-modal-in">
                <h2 className="text-xl font-semibold mb-4">Edit Instructor Details</h2>

                <div className="mb-5 flex flex-col items-start gap-4 rounded-2xl border border-gray-100 bg-gray-50 p-4 sm:flex-row sm:items-center">
                    <img
                        src={currentPicture}
                        alt="Instructor profile"
                        className="h-20 w-20 rounded-full object-cover object-top border border-gray-200"
                    />
                    <div>
                        <p className="text-sm font-medium text-gray-800">Profile Image</p>
                        <p className="text-xs text-gray-500">JPG, PNG, GIF, or WebP. Max 5MB.</p>
                        <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="mt-3 inline-flex items-center gap-2 rounded-full bg-black px-4 py-2 text-sm font-medium text-white hover:bg-gray-800"
                        >
                            <FaCamera className="text-xs" />
                            Change Image
                        </button>
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            onChange={handleProfilePictureChange}
                            className="hidden"
                        />
                    </div>
                </div>

                {/* Mode Dropdown */}
                <div className="mb-4">
                    <label className="block text-sm font-medium mb-1">Mode</label>
                    <select
                        value={form.mode || "online"}
                        onChange={(e) => handleChange('mode', e.target.value)}
                        className="w-full border rounded-2xl border-gray-300 rounded-sm px-3 py-2"
                    >
                        <option value="online">Online</option>
                        <option value="offline">Offline</option>
                        <option value="hybrid">Hybrid (Online + Offline)</option>
                    </select>
                </div>

                <div className="mb-4">
                    <label className="block text-sm font-medium mb-1">Employee unit</label>
                    <EmployeeUnitSelect
                        value={form.employeeUnit || ""}
                        onChange={setEmployeeUnit}
                        placeholder={form.employeeId ? `Keep ${form.employeeId}` : "No employee ID yet — pick a unit"}
                        exclude={/^([A-Z]{3})I\d/.exec(form.employeeId || "")?.[1]}
                        className="w-full border rounded-2xl border-gray-300 px-3 py-2"
                    />
                    {form.employeeUnit && (
                        <p className="mt-1 text-xs text-amber-700">
                            Saving gives them the next {form.employeeUnit}I number (e.g. {form.employeeUnit}I001).
                            {form.employeeId ? ` ${form.employeeId} is retired and never reused.` : ""}
                        </p>
                    )}
                </div>

                {/* Teaching Languages */}
                <div className="mb-4">
                    <label className="block text-sm font-medium mb-1">Teaching Languages</label>
                    <ReactSelect
                        isMulti
                        options={LANGUAGE_OPTIONS}
                        value={toLanguageOptions(form.teachLanguages)}
                        onChange={(selected) =>
                            handleChange('teachLanguages', (selected || []).map((option) => option.value))
                        }
                        placeholder="Select languages"
                        closeMenuOnSelect={false}
                        styles={LANGUAGE_SELECT_STYLES}
                    />
                </div>

                {/* Reporting line + branches (offline/hybrid only) */}
                <div className="mb-4">
                    <InstructorPlacementFields
                        reportsTo={form.reportsTo}
                        branchIds={form.branchIds}
                        mode={form.mode}
                        onChange={({ reportsTo, branchIds }) =>
                            setForm((prev) => ({ ...prev, reportsTo, branchIds }))
                        }
                    />
                </div>

                {/* Actions */}
                <div className="sticky bottom-0 -mx-4 mt-6 flex flex-col-reverse gap-3 bg-white/95 px-4 py-3 sm:static sm:mx-0 sm:flex-row sm:justify-end sm:bg-transparent sm:p-0">
                    <button
                        onClick={onClose}
                        disabled={saving}
                        className="px-4 py-2 rounded-2xl bg-gray-200 text-gray-800 rounded-sm hover:bg-gray-300"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleSubmit}
                        disabled={saving}
                        className="px-4 py-2 rounded-2xl bg-blue-600 text-white rounded-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        {saving ? "Saving..." : "Save"}
                    </button>
                </div>
                <ProfileImageCropper
                    file={pendingCropFile}
                    onApply={handleCropApply}
                    onCancel={handleCropCancel}
                />
            </div>
        </div>
    );
};

export default EditInstructorModal;
