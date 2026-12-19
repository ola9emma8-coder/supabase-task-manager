import { useState, useEffect, type FormEvent, type ChangeEvent, type CSSProperties } from "react";
import { supabase } from "../../supabase-client";

const useIsMobile = (breakpoint = 600) => {
  const [isMobile, setIsMobile] = useState(window.innerWidth <= breakpoint);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth <= breakpoint);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [breakpoint]);

  return isMobile;
};

export const Auth = () => {
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "error" | "info"; text: string } | null>(null);
  const [focused, setFocused] = useState<"email" | "password" | null>(null);
  const [hoverSubmit, setHoverSubmit] = useState(false);
  const isMobile = useIsMobile();

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setMessage(null);

    if (isSignUp) {
      const { data, error: signUpError } = await supabase.auth.signUp({ email, password });
      if (signUpError) {
        console.error("Error signing up:", signUpError.message);
        setMessage({ type: "error", text: signUpError.message });
      } else if (!data.session) {
        setMessage({
          type: "info",
          text: "Account created. Check your email to confirm it, then sign in.",
        });
      }
    } else {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      if (signInError) {
        console.error("Error signing in:", signInError.message);
        setMessage({ type: "error", text: signInError.message });
      }
    }

    setLoading(false);
  };

  const inputStyle = (name: "email" | "password"): CSSProperties => ({
    width: "100%",
    boxSizing: "border-box",
    padding: "0.75rem 0.9rem",
    marginBottom: "1rem",
    fontSize: "1rem", // 16px stops iPhones zooming in on focus
    color: "#1f2340",
    background: "#fff",
    border: `1px solid ${focused === name ? "#5b5bf0" : "#e3e6f3"}`,
    borderRadius: "10px",
    outline: "none",
    boxShadow: focused === name ? "0 0 0 3px #eeeefe" : "none",
    transition: "border-color 0.15s ease, box-shadow 0.15s ease",
  });

  const labelStyle: CSSProperties = {
    display: "block",
    marginBottom: "0.4rem",
    fontSize: "0.85rem",
    fontWeight: 600,
    color: "#1f2340",
  };

  return (
    <div
      style={{
        minHeight: "100dvh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "1rem",
        boxSizing: "border-box",
        background: "linear-gradient(135deg, #eeeefe 0%, #f4f5fb 60%)",
        fontFamily: `-apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`,
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "400px",
          background: "#fff",
          borderRadius: "18px",
          padding: isMobile ? "1.5rem 1.25rem" : "2rem",
          boxSizing: "border-box",
          border: "1px solid #e3e6f3",
          boxShadow: "0 20px 50px rgba(31, 35, 64, 0.1)",
        }}
      >
        <div
          style={{
            width: "48px",
            height: "48px",
            borderRadius: "14px",
            background: "#5b5bf0",
            color: "#fff",
            fontSize: "1.5rem",
            fontWeight: 700,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            margin: "0 auto 1rem",
            boxShadow: "0 8px 20px rgba(91, 91, 240, 0.35)",
          }}
        >
          ✓
        </div>

        <h2
          style={{
            margin: 0,
            textAlign: "center",
            fontSize: isMobile ? "1.3rem" : "1.5rem",
            color: "#1f2340",
          }}
        >
          {isSignUp ? "Create your account" : "Welcome back"}
        </h2>
        <p
          style={{
            margin: "0.4rem 0 1.5rem",
            textAlign: "center",
            color: "#6b7192",
            fontSize: "0.92rem",
          }}
        >
          {isSignUp
            ? "Sign up to start managing your tasks."
            : "Sign in to continue to your tasks."}
        </p>

        <form onSubmit={handleSubmit}>
          <label style={labelStyle}>Email</label>
          <input
            type="email"
            placeholder="you@example.com"
            value={email}
            required
            onFocus={() => setFocused("email")}
            onBlur={() => setFocused(null)}
            onChange={(e: ChangeEvent<HTMLInputElement>) => setEmail(e.target.value)}
            style={inputStyle("email")}
          />

          <label style={labelStyle}>Password</label>
          <input
            type="password"
            placeholder="At least 6 characters"
            value={password}
            required
            minLength={6}
            onFocus={() => setFocused("password")}
            onBlur={() => setFocused(null)}
            onChange={(e: ChangeEvent<HTMLInputElement>) => setPassword(e.target.value)}
            style={inputStyle("password")}
          />

          {message && (
            <div
              style={{
                padding: "0.7rem 0.9rem",
                borderRadius: "10px",
                fontSize: "0.88rem",
                marginBottom: "1rem",
                background: message.type === "error" ? "#fdecec" : "#e8f6ee",
                color: message.type === "error" ? "#e5484d" : "#1f8a4c",
              }}
            >
              {message.text}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            onMouseEnter={() => setHoverSubmit(true)}
            onMouseLeave={() => setHoverSubmit(false)}
            style={{
              width: "100%",
              padding: "0.8rem",
              border: "none",
              borderRadius: "10px",
              fontSize: "0.95rem",
              fontWeight: 600,
              color: "#fff",
              background: hoverSubmit ? "#4a4ae0" : "#5b5bf0",
              boxShadow: "0 4px 12px rgba(91, 91, 240, 0.25)",
              cursor: loading ? "not-allowed" : "pointer",
              opacity: loading ? 0.6 : 1,
              transition: "background 0.15s ease",
            }}
          >
            {loading ? "Please wait..." : isSignUp ? "Sign Up" : "Sign In"}
          </button>
        </form>

        <p
          style={{
            textAlign: "center",
            margin: "1.25rem 0 0",
            fontSize: "0.9rem",
            color: "#6b7192",
          }}
        >
          {isSignUp ? "Already have an account?" : "Don't have an account?"}{" "}
          <button
            type="button"
            onClick={() => {
              setIsSignUp(!isSignUp);
              setMessage(null);
            }}
            style={{
              background: "none",
              border: "none",
              padding: 0,
              color: "#5b5bf0",
              fontWeight: 600,
              fontSize: "0.9rem",
              cursor: "pointer",
            }}
          >
            {isSignUp ? "Sign in" : "Sign up"}
          </button>
        </p>
      </div>
    </div>
  );
};