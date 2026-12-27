'use client';

import { EdContainer, EdHeading } from '@/components/editorial/kit';
import { StudentCareerHub } from '@/features/student/wave6-career';

export default function CareersPage() {
  return (
    <div className="pb-10">
      <EdHeading
        label="Career Hub"
        title="Internships, apprenticeships and entry-level roles."
        lead="Apply to published roles from verified employers. No fee is charged to students."
      />
      <section className="py-8">
        <EdContainer>
          <StudentCareerHub />
        </EdContainer>
      </section>
    </div>
  );
}

