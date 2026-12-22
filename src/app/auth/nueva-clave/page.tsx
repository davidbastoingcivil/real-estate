import { Suspense } from "react";
import NewPasswordForm from "./NewPasswordForm";

export const metadata = { title: "Nueva contraseña | Plataforma inmobiliaria" };

export default function NewPasswordPage() {
  return <main className="admin-login-page auth-page">
    <Suspense><NewPasswordForm/></Suspense>
  </main>;
}
