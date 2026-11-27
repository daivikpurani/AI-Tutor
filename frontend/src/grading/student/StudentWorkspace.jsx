import React from 'react';
import Workspace from '../shared/Workspace';
import { useHashRoute } from '../shared/hooks';
import AssignmentDetail from './AssignmentDetail';
import Grades from './Grades';
import Home from './Home';

const NAV = [
  { key: '', label: 'My assignments', icon: 'clipboard' },
  { key: 'grades', label: 'Grades', icon: 'award' },
];

export default function StudentWorkspace() {
  const [route, navigate] = useHashRoute();
  const [page, param] = route;

  let content;
  if (page === 'assignment' && param) {
    content = <AssignmentDetail key={param} assignmentId={Number(param)} navigate={navigate} />;
  } else if (page === 'grades') {
    content = <Grades navigate={navigate} />;
  } else {
    content = <Home navigate={navigate} />;
  }

  const active = page === 'grades' ? 'grades' : '';
  return (
    <Workspace roleLabel="Student" nav={NAV} active={active} onNavigate={navigate}>
      {content}
    </Workspace>
  );
}
