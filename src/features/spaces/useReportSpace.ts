// src/features/spaces/useReportSpace.ts
import { messageOf } from '@/lib/supabaseErrors';
import { useAsk } from '@/components/ConfirmDialog';
import { useToast } from '@/components/Toast';
import { reportSpace } from './api';

/** Asks what is wrong, sends it, and says so. The same from the list and from inside a space. */
export function useReportSpace() {
  const ask = useAsk();
  const toast = useToast();

  return async (space: { id: string; name: string }) => {
    const reason = await ask({
      title: `Report ${space.name}?`,
      body: 'We’ll take a look. They aren’t told who reported it.',
      inputLabel: 'What’s wrong? You can leave this empty.',
      maxLength: 500,
      confirmLabel: 'Report',
    });
    if (reason === null) return;
    try {
      await reportSpace(space.id, reason);
      toast('Reported. Thanks for telling us.');
    } catch (caught) {
      toast(messageOf(caught, 'Could not send that report.'), 'error');
    }
  };
}
