import React, { useEffect, useState } from 'react';
import Workspace from '../shared/Workspace';
import { useHashRoute, useLoader } from '../shared/hooks';
import { fetchMySections } from '../api';
import { EmptyState, Loading } from '../shared/ui';
import Dashboard from './Dashboard';
import Assignments from './Assignments';
import CreateAssignment from './CreateAssignment';
import Materials from './Materials';
import Review from './Review';

const SECTION_KEY = 'gradingProfessorSection';

const NAV = [
  { key: '', label: 'Overview', icon: 'home' },
  { key: 'review', label: 'Review & grade', icon: 'inbox' },
  { key: 'assignments', label: 'Assignments', icon: 'clipboard' },
  { key: 'materials', label: 'Course materials', icon: 'layers' },
];

function useSelectedSection(sections) {
  const [sectionId, setSectionId] = useState(() => Number(sessionStorage.getItem(SECTION_KEY)) || null);

  useEffect(() => {
    if (!sections?.length) return;
    if (!sections.some((s) => s.id === sectionId)) setSectionId(sections[0].id);
  }, [sections, sectionId]);

  useEffect(() => {
    if (sectionId) sessionStorage.setItem(SECTION_KEY, String(sectionId));
  }, [sectionId]);

  return [sectionId, setSectionId];
}

export default function ProfessorWorkspace() {
  const [route, navigate] = useHashRoute();
  // Polled so the "to review" badge updates as students submit.
  const { data: sections, refresh: refreshSections } = useLoader(fetchMySections, [], { pollMs: 8000 });
  const [sectionId, setSectionId] = useSelectedSection(sections);
  const [page, ...params] = route;
  const toReview = (sections || []).reduce((n, s) => n + s.to_review_count, 0);

  const nav = NAV.map((item) => (item.key === 'review' ? { ...item, badge: toReview } : item));
  const sectionProps = { sections: sections || [], sectionId, onSectionChange: setSectionId };

  function content() {
    if (!sections) return <Loading />;
    if (page === undefined) return <Dashboard navigate={navigate} onSectionChange={setSectionId} />;
    if (!sections.length) {
      return (
        <EmptyState icon="users" title="No course sections assigned yet">
          A moderator assigns course sections to instructors. Once you are assigned a section,
          you can add materials, create assignments and grade submissions here.
        </EmptyState>
      );
    }
    switch (page) {
      case 'assignments':
        return params[0] === 'new'
          ? <CreateAssignment {...sectionProps} navigate={navigate} onCreated={refreshSections} />
          : <Assignments {...sectionProps} navigate={navigate} />;
      case 'materials':
        return <Materials {...sectionProps} onUploaded={refreshSections} />;
      case 'review':
        return (
          <Review
            {...sectionProps}
            assignmentId={Number(params[0]) || null}
            submissionId={Number(params[1]) || null}
            navigate={navigate}
            onGraded={refreshSections}
          />
        );
      default:
        return <Dashboard navigate={navigate} onSectionChange={setSectionId} />;
    }
  }

  return (
    <Workspace roleLabel="Professor" nav={nav} active={page || ''} onNavigate={navigate}>
      {content()}
    </Workspace>
  );
}
