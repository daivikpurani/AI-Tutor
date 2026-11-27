import React from 'react';
import './Grading.css';
import { AuthProvider, useAuth } from './auth/AuthContext';
import AuthScreen from './auth/AuthScreen';
import ProfessorWorkspace from './professor/ProfessorWorkspace';
import StudentWorkspace from './student/StudentWorkspace';
import { ToastProvider } from './shared/Toast';
import { Loading } from './shared/ui';

function GradingRouter() {
  const { user, status } = useAuth();
  if (status === 'checking') return <div className="g-center"><Loading label="Restoring your session…" /></div>;
  if (!user) return <AuthScreen />;
  return user.role === 'professor' ? <ProfessorWorkspace /> : <StudentWorkspace />;
}

export default function Grading() {
  return (
    <div className="grading-page">
      <AuthProvider>
        <ToastProvider>
          <GradingRouter />
        </ToastProvider>
      </AuthProvider>
    </div>
  );
}
