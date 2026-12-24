import { buildSession, MODES } from './core/exercise';
import { MixedSession } from './core/mixedSession';
import { QuizSession } from './core/session';
import type { ModeId } from './core/types';
import { getSection } from './data/sections';
import { mount } from './ui/dom';
import { homeView } from './ui/home';
import { phraseListView } from './ui/phraseList';
import { runQuiz } from './ui/quiz';
import { roundReportView } from './ui/roundReport';
import { sectionView } from './ui/section';
import { getProgress } from './ui/store';
import { summaryView } from './ui/summary';

export const SESSION_LENGTH = 10;

export function route(root: HTMLElement): void {
  document.onkeydown = null;
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const [page, id, mode] = parts;
  const section = id ? getSection(id) : undefined;

  if (page === 'section' && section) {
    mount(root, ...sectionView(section, () => route(root)));
  } else if (page === 'list' && section) {
    mount(root, ...phraseListView(section));
  } else if (page === 'quiz' && section && mode === 'mixed') {
    const start = () => {
      const before = getProgress();
      const session = new MixedSession(section, before, Date.now());
      if (session.total) runQuiz(root, section, session, () => roundReportView(section, session, before, start));
      // The section page explains why there is nothing to do.
      else mount(root, ...sectionView(section, () => route(root)));
    };
    start();
  } else if (page === 'quiz' && section && mode && mode in MODES) {
    const start = () => {
      const before = getProgress();
      const session = new QuizSession(buildSession(section, mode as ModeId, before, SESSION_LENGTH));
      runQuiz(root, section, session, () => summaryView(section, session, before, start));
    };
    start();
  } else {
    if (location.hash && location.hash !== '#/') history.replaceState(null, '', '#/');
    mount(root, ...homeView());
  }
}
