import { createBrowserRouter, RouterProvider } from 'react-router';
import { Gallery } from '../gallery/Gallery';
import { Notebook } from '../gonios/Notebook';
import { StartScreen } from '../paidi/StartScreen';
import { Home } from './Home';

/**
 * One app, two sides: `/paidi` is the child's tablet, `/gonios` the parent's
 * notebook. Addresses are in Greek written with Latin letters, like the
 * design boards.
 */
const router = createBrowserRouter([
  { path: '/', element: <Home /> },
  { path: '/gallery', element: <Gallery /> },
  { path: '/paidi', element: <StartScreen /> },
  { path: '/gonios', element: <Notebook tab="notes" /> },
  { path: '/gonios/mathimata', element: <Notebook tab="lessons" /> },
  { path: '/gonios/paidi', element: <Notebook tab="child" /> },
]);

export function App() {
  return <RouterProvider router={router} />;
}
