'use client';

import { useRouter } from 'next/navigation';
import { EdButton, EdContainer, EdHeading } from '@/components/editorial/kit';
import { StudentBenefitsPanel, StudentLearningHub } from '@/features/student/wave7-learning';

export default function LearningPage() {
  const router = useRouter();
  return (
    <>
      <EdHeading
        label="Learning partners"
        title="Courses that go beyond the syllabus."
        lead="Programmes, offers and student benefits from approved learning providers."
      >
        <EdButton variant="secondary" onClick={() => router.push('/partner')}>
          Become a learning partner
        </EdButton>
      </EdHeading>
      <section className="py-10 md:py-14">
        <EdContainer className="space-y-8">
          <StudentLearningHub />
          <StudentBenefitsPanel />
        </EdContainer>
      </section>
    </>
  );
}
