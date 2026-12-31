// src/features/coursework/ScheduleOffer.tsx
import { Link } from 'react-router-dom';
import { isNews, termName, type FoundSchedule } from '@/domain/omnivoxSchedule';
import type { ClassMeeting } from '@/domain/types';
import { rowClassName } from '@/components/Layout';
import TwoLines from '@/components/TwoLines';
import { useCoursework } from './api';

/** The class schedule from Omnivox, while it has something the student's own does not. */
export function useScheduleOffer(classes: readonly ClassMeeting[]): FoundSchedule | null {
  const found = useCoursework().data?.schedule ?? null;
  return found && isNews(found, classes) ? found : null;
}

export default function ScheduleOffer({ found, hasClasses }: { found: FoundSchedule; hasClasses: boolean }) {
  return (
    <Link to="/schedule/omnivox" className={rowClassName}>
      <TwoLines
        title={hasClasses ? `Omnivox has a ${termName(found.term)} schedule for you` : `Your ${termName(found.term)} classes are here`}
        detail={hasClasses ? 'Check it, then save. Yours stays until you do.' : 'From Omnivox. Check them, then save.'}
      />
    </Link>
  );
}
