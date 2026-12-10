import { createBrowserRouter, RouterProvider } from 'react-router';
import { Gallery } from '../gallery/Gallery';
import { ACCOUNT_PATH, ADD_TABLET_PATH, PICTURES_PATH } from '../gonios/account-path';
import { AccountPage } from '../gonios/AccountPage';
import { AddTablet } from '../gonios/AddTablet';
import { ChildName } from '../gonios/ChildName';
import { NAME_PATH, ORDER_PATH, VOICE_PATH } from '../gonios/ChildSettings';
import { Notebook } from '../gonios/Notebook';
import { PicturesPage } from '../gonios/PicturesPage';
import { PrepareLesson } from '../gonios/PrepareLesson';
import { StageOrder } from '../gonios/StageOrder';
import { VoicePage } from '../gonios/VoicePage';
import { WorksheetPage } from '../gonios/WorksheetPage';
import { LessonPage } from '../paidi/LessonPage';
import { DEVICE_PATH, DevicePage } from './DevicePage';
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
  { path: NAME_PATH, element: <ChildName /> },
  { path: ORDER_PATH, element: <StageOrder /> },
  { path: VOICE_PATH, element: <VoicePage /> },
  { path: '/gonios/mathimata/:lessonId/foni', element: <VoicePage /> },
  { path: '/gonios/mathimata/:lessonId/fyllo', element: <WorksheetPage /> },
  { path: ACCOUNT_PATH, element: <AccountPage /> },
  { path: ADD_TABLET_PATH, element: <AddTablet /> },
  { path: PICTURES_PATH, element: <PicturesPage /> },
  { path: DEVICE_PATH, element: <DevicePage /> },
]);

export function App() {
  return (
    <TabletProvider>
      <RouterProvider router={router} />
    </TabletProvider>
  );
}
