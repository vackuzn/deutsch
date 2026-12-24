import { buildSession, MODES } from './core/exercise';
import { QuizSession } from './core/session';
import type { ModeId } from './core/types';
import { getSection } from './data/sections';
import { mount } from './ui/dom';
import { homeView } from './ui/home';
import { phraseListView } from './ui/phraseList';
import { runQuiz } from './ui/quiz';
import { sectionView } from './ui/section';
import { getProgress } from './ui/store';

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
  } else if (page === 'quiz' && section && mode && mode in MODES) {
    const start = () => runQuiz(root, section, new QuizSession(buildSession(section, mode as ModeId, getProgress(), SESSION_LENGTH)), start);
    start();
  } else {
    if (location.hash && location.hash !== '#/') history.replaceState(null, '', '#/');
    mount(root, ...homeView());
  }
}
