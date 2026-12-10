import { createBrowserRouter, RouterProvider } from 'react-router';
import { Gallery } from '../gallery/Gallery';
import { Notebook } from '../gonios/Notebook';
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
  { path: '/gonios/paidi', element: <Notebook tab="child" /> },
]);

export function App() {
  return (
    <TabletProvider>
      <RouterProvider router={router} />
    </TabletProvider>
  );
}
