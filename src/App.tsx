import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ToastProvider } from './components/ui/toast';
import { AuthGate } from './auth/AuthGate';
import { AppLayout } from './components/layout/AppLayout';
import { CommandCenter } from './pages/CommandCenter';
import { Projects } from './pages/Projects';
import { ProjectDetail } from './pages/ProjectDetail';
import { Agents } from './pages/Agents';
import { AgentDetail } from './pages/AgentDetail';
import { ManagerHub } from './pages/ManagerHub';
import { Inbox } from './pages/Inbox';
import { Approvals } from './pages/Approvals';
import { ApprovalDetail } from './pages/ApprovalDetail';
import { WorkflowStudio } from './pages/WorkflowStudio';
import { WorkflowEditor } from './pages/WorkflowEditor';
import { Integrations } from './pages/Integrations';
import { Knowledge } from './pages/Knowledge';
import { Briefing } from './pages/Briefing';
import { Settings } from './pages/Settings';
import { NotFound } from './pages/NotFound';

export default function App() {
  return (
    <ToastProvider>
      <AuthGate>
      <BrowserRouter>
        <Routes>
          <Route element={<AppLayout />}>
            <Route index element={<CommandCenter />} />
            <Route path="briefing" element={<Briefing />} />
            <Route path="projects" element={<Projects />} />
            <Route path="projects/:projectId" element={<ProjectDetail />} />
            <Route path="agents" element={<Agents />} />
            <Route path="agents/:agentId" element={<AgentDetail />} />
            <Route path="manager" element={<ManagerHub />} />
            <Route path="inbox" element={<Inbox />} />
            <Route path="approvals" element={<Approvals />} />
            <Route path="approvals/:approvalId" element={<ApprovalDetail />} />
            <Route path="workflows" element={<WorkflowStudio />} />
            <Route path="workflows/:workflowId" element={<WorkflowEditor />} />
            <Route path="integrations" element={<Integrations />} />
            <Route path="knowledge" element={<Knowledge />} />
            <Route path="settings" element={<Settings />} />
            <Route path="command-center" element={<Navigate to="/" replace />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </BrowserRouter>
      </AuthGate>
    </ToastProvider>
  );
}
