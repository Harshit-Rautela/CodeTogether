
import { Code2 } from "lucide-react";
import { Link } from "react-router-dom";
import "../styles/auth.css";

function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <main className="auth-page">
      <div className="auth-background-glow" />

      <Link to="/" className="auth-brand">
        <span className="auth-brand-icon">
          <Code2 size={23} />
        </span>
        <span>CodeTogether</span>
      </Link>

      <section className="auth-card">
        <div className="auth-card-heading">
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>

        {children}

        <div className="auth-footer">
          {footer}
        </div>
      </section>

      <p className="auth-bottom-text">
        Build together. Create together.
      </p>
    </main>
  );
}

export default AuthLayout;
