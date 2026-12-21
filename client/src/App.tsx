import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { lazy, Suspense } from "react";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";
import ApiDocs from "./pages/ApiDocs";

const Admin = lazy(() => import("./pages/Admin"));

function AdminLoading() {
  return <div className="page-loading" role="status" aria-live="polite">جارٍ تحميل لوحة المالك...</div>;
}

function Router(){return <Switch><Route path="/" component={Home}/><Route path="/admin" component={()=><Suspense fallback={<AdminLoading />}><Admin /></Suspense>}/><Route path="/admin/" component={()=><Suspense fallback={<AdminLoading />}><Admin /></Suspense>}/><Route path="/owner" component={()=><Suspense fallback={<AdminLoading />}><Admin /></Suspense>}/><Route path="/api-docs" component={ApiDocs}/><Route path="/404" component={NotFound}/><Route component={NotFound}/></Switch>}
export default function App(){return <ErrorBoundary><ThemeProvider defaultTheme="light"><TooltipProvider><Toaster/><Router/></TooltipProvider></ThemeProvider></ErrorBoundary>}
