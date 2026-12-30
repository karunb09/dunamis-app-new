import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { FaPlus } from 'react-icons/fa';
import Instructor from './Instructor/Instructor';
import Applications from './Instructor/Applications';
import ScheduleChangeRequests from './Instructor/ScheduleChangeRequests';
import PageHeader, { HeaderButton } from '../../../components/PageHeader';
import PageTabBar from '../../../components/PageTabBar';

const TABS = ['Instructor', 'Applications', 'Schedule Change Requests'];
const TAB_LABELS = [
    { id: 'Instructor', label: 'Instructors' },
    { id: 'Applications', label: 'Applications' },
    { id: 'Schedule Change Requests', label: 'Schedule changes' },
];
const LOCAL_STORAGE_KEY = 'instructorManagementActiveTab';

const InstructorManagementPage = () => {
    const navigate = useNavigate();
    // ?tab= links straight to a tab; otherwise the last one used opens.
    const [searchParams, setSearchParams] = useSearchParams();
    const [activeTab, setActiveTab] = useState(
        () =>
            [searchParams.get('tab'), localStorage.getItem(LOCAL_STORAGE_KEY)].find((tab) => TABS.includes(tab)) ||
            'Instructor'
    );

    const handleTabChange = (tab) => {
        setActiveTab(tab);
        localStorage.setItem(LOCAL_STORAGE_KEY, tab);
        setSearchParams({}, { replace: true });
    };

    const renderTabContent = () => {
        switch (activeTab) {
            case 'Instructor':
                return <Instructor  />;
            case 'Applications':
                return <Applications  />;
            case 'Schedule Change Requests':
                return <ScheduleChangeRequests />;
            default:
                return null;
        }
    };

    return (
        <div className="min-h-screen sm:bg-slate-50/40 sm:p-6">
            <PageHeader
                eyebrow="User Management"
                title="Instructors"
                description="Manage active instructors and review new applications."
            >
                {activeTab === 'Instructor' && (
                    <HeaderButton
                        icon={<FaPlus size={12} />}
                        onClick={() => navigate('/admin/instructor-management/add-instructor')}
                    >
                        Add Instructor
                    </HeaderButton>
                )}
            </PageHeader>
            <div className="mb-4">
                <PageTabBar tabs={TAB_LABELS} activeTab={activeTab} onChange={handleTabChange} stretch />
            </div>
            {renderTabContent()}
        </div>
    );
};

export default InstructorManagementPage;
