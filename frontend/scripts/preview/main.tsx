import { createRoot } from 'react-dom/client';
import { Classroom } from '@/components/shell/Classroom';
import { Home } from '@/components/shell/Home';
import { Lessons } from '@/components/shell/Lessons';
import { Projects } from '@/components/shell/Projects';
import { Shell } from '@/components/shell/Shell';
import { ToolPage } from '@/components/shell/ToolPage';
import { usePath } from '@/lib/nav';
import { findTool } from '@/modules/registry';

function App() {
  const path = usePath(), [, m, t] = path.split('/');
  return <Shell>{path === '/lessons' ? <Lessons /> : path === '/classroom' ? <Classroom /> : path === '/projects' ? <Projects /> : findTool(m, t) ? <ToolPage key={path} moduleId={m} toolId={t} /> : <Home />}</Shell>;
}
createRoot(document.getElementById('root')!).render(<App />);
