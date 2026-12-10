import { createBrowserRouter, RouterProvider } from 'react-router';
import { Gallery } from '../gallery/Gallery';
import { Notebook } from '../gonios/Notebook';
import { PrepareLesson } from '../gonios/PrepareLesson';
import { LessonPage } from '../paidi/LessonPage';
import { Home } from './Home';
import { TabletProvider } from './tablet';

/**
 * One app, two sides: `/paidi` is the child's tablet, `/gonios` the parent's
 * notebook. Addresses are in Greek written with Latin letters, like the
 * design boards.
 */
const router = createBrowserRouter([
  { path: '/', element: <Home /> },
  { path: '/gallery', element: <Gallery /> },
  { path: '/paidi', element: <LessonPage /> },
  { path: '/gonios', element: <Notebook tab="notes" /> },
  { path: '/gonios/mathimata', element: <Notebook tab="lessons" /> },
  { path: '/gonios/mathimata/:lessonId/endiaferon', element: <PrepareLesson step="interest" /> },
  { path: '/gonios/mathimata/:lessonId/proepiskopisi', element: <PrepareLesson step="preview" /> },
  { path: '/gonios/mathimata/:lessonId/etoimo', element: <PrepareLesson step="ready" /> },
  { path: '/gonios/paidi', element: <Notebook tab="child" /> },
]);

export function App() {
  return (
    <TabletProvider>
      <RouterProvider router={router} />
    </TabletProvider>
  );
}
