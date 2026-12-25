import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Instructor from './Instructor/Instructor';
import Applications from './Instructor/Applications';
import ScheduleChangeRequests from './Instructor/ScheduleChangeRequests';
import PageTabBar from '../../../components/PageTabBar';

const TABS = ['Instructor', 'Applications', 'Schedule Change Requests'];
const LOCAL_STORAGE_KEY = 'instructorManagementActiveTab';

const InstructorManagementPage = () => {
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
        <div className="min-h-screen bg-slate-50/40 p-6">
            <div className="mb-6">
                <p className="text-xs font-semibold uppercase tracking-widest text-orange-500">
                    User Management
                </p>
                <h1 className="mt-1 text-2xl font-bold text-slate-900">Instructors</h1>
                <p className="mt-0.5 text-sm text-slate-500">
                    Manage active instructors and review new applications.
                </p>
            </div>
            <div className="mb-6">
                <PageTabBar tabs={TABS} activeTab={activeTab} onChange={handleTabChange} />
            </div>
            {renderTabContent()}
        </div>
    );
};

export default InstructorManagementPage;
