import { Suspense } from "react";
import LoginForm from "./LoginForm";

export const metadata = { title: "Acceso | Plataforma inmobiliaria" };

export default function LoginPage() {
  return <main className="admin-login-page auth-page">
    <Suspense><LoginForm/></Suspense>
  </main>;
}
