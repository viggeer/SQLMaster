import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthPage, CabinetPage, HomePage, MaterialPage, SandboxPage, TaskPage, TasksPage, TopicPage, TopicsPage } from './pages/Pages';

export default function App() {
  return <Routes>
    <Route path="/" element={<HomePage />} />
    <Route path="/login" element={<AuthPage />} />
    <Route path="/register" element={<AuthPage register />} />
    <Route path="/topics" element={<TopicsPage />} />
    <Route path="/topics/:id" element={<TopicPage />} />
    <Route path="/materials/:id" element={<MaterialPage />} />
    <Route path="/tasks" element={<TasksPage />} />
    <Route path="/tasks/:id" element={<TaskPage />} />
    <Route path="/sandbox" element={<SandboxPage />} />
    <Route path="/cabinet/:section" element={<CabinetPage />} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>;
}
