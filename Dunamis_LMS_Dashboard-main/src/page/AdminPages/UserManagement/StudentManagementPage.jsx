import React, { useState, useEffect } from 'react';
import { useSelector } from 'react-redux';
import { useSearchParams } from 'react-router-dom';
import { FaPlus } from 'react-icons/fa';
import EnrolledStudents from './Students/EnrolledStudents';
import RegisteredStudents from './Students/RegisteredStudents';
import DemoStudents from './Students/DemoStudents';
import ManualEnrollForm from './Students/ManualEnrollForm';
import PageHeader, { HeaderButton } from '../../../components/PageHeader';
import PageTabBar from '../../../components/PageTabBar';
import { hasPermission } from '../../../utils/permissions';
import ScopeBanner from '../../../components/org/ScopeBanner';

const TABS = ['Enrolled Students', 'Registered Students', 'Demo Students'];
const TAB_LABELS = [
    { id: 'Enrolled Students', label: 'Enrolled' },
    { id: 'Registered Students', label: 'Registered' },
    { id: 'Demo Students', label: 'Demo' },
];

const StudentManagementPage = () => {
    // ?tab= links straight to a tab; otherwise the last one used opens.
    const [searchParams, setSearchParams] = useSearchParams();
    const [activeTab2, setActiveTab] = useState(
        () =>
            [searchParams.get('tab'), localStorage.getItem('activeTab2')].find((tab) => TABS.includes(tab)) ||
            'Enrolled Students'
    );
    const [enrollModalOpen, setEnrollModalOpen] = useState(false);

    const { user } = useSelector((state) => state.auth);
    const canManualEnroll = hasPermission(user, 'studentManagement', 'financials');

    useEffect(() => {
        localStorage.setItem('activeTab2', activeTab2);
    }, [activeTab2]);

    const handleTabChange = (tab) => {
        setActiveTab(tab);
        setSearchParams({}, { replace: true });
    };

    const renderTabContent = () => {
        switch (activeTab2) {
            case 'Enrolled Students':
                return <EnrolledStudents />;
            case 'Registered Students':
                return <RegisteredStudents />;
            case 'Demo Students':
                return <DemoStudents />;
            default:
                return null;
        }
    };

    return (
        <div className="min-h-screen sm:bg-slate-50/40 sm:p-6">
            <PageHeader
                eyebrow="User Management"
                title="Students"
                description="Manage enrolled, registered, and demo students."
            >
                {canManualEnroll && (
                    <HeaderButton icon={<FaPlus size={12} />} onClick={() => setEnrollModalOpen(true)}>
                        Manual Enroll
                    </HeaderButton>
                )}
            </PageHeader>
            <ScopeBanner className="mb-4 sm:mb-6" />
            <div className="mb-4">
                <PageTabBar tabs={TAB_LABELS} activeTab={activeTab2} onChange={handleTabChange} stretch />
            </div>
            {renderTabContent()}

            {enrollModalOpen && (
                <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 px-4 py-8 motion-safe:animate-fade-in">
                    <div className="relative w-full max-w-2xl rounded-2xl bg-white shadow-xl motion-safe:animate-modal-in">
                        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
                            <h2 className="text-lg font-bold text-slate-900">Manual Cash Enrollment</h2>
                            <button
                                onClick={() => setEnrollModalOpen(false)}
                                aria-label="Close"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                            >
                                ✕
                            </button>
                        </div>
                        <div className="px-6 py-4">
                            <ManualEnrollForm onSuccess={() => setEnrollModalOpen(false)} />
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default StudentManagementPage;
