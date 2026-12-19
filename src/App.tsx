import { useEffect, useState, type CSSProperties, type FormEvent } from "react";
import { supabase } from "./supabase-client";
import { Auth } from "./assets/components/Auth.tsx";
import type { Session } from "@supabase/supabase-js";

interface Task {
  id: number;
  title: string;
  description: string;
  created_at: string;
  file_path: string | null;
}

const BUCKET = "task-files";

const c = {
  bg: "#f4f5fb",
  card: "#ffffff",
  text: "#1f2340",
  muted: "#6b7192",
  border: "#e3e6f3",
  primary: "#5b5bf0",
  primaryHover: "#4a4ae0",
  primarySoft: "#eeeefe",
  danger: "#e5484d",
  dangerSoft: "#fdecec",
  dangerHover: "#fbdcdc",
};

const useIsMobile = (breakpoint = 600) => {
  const [isMobile, setIsMobile] = useState(window.innerWidth <= breakpoint);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth <= breakpoint);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [breakpoint]);

  return isMobile;
};

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [newTask, setNewTask] = useState({ title: "", description: "" });
  const [tasks, setTasks] = useState<Task[]>([]);
  const [newDescription, setNewDescription] = useState<string>("");

  // storage state
  const [file, setFile] = useState<File | null>(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [fileUrls, setFileUrls] = useState<Record<string, string>>({});

  // UI state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [focused, setFocused] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const isMobile = useIsMobile();

  useEffect(() => {
    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setSession(session);
      }
    );

    return () => listener.subscription.unsubscribe();
  }, []);

  const fetchTasks = async () => {
    const { error, data } = await supabase
      .from("tasks")
      .select("*")
      .order("created_at", { ascending: true });

    if (error) {
      console.error("Error fetching tasks:", error.message);
      return;
    }
    setTasks(data);

    const paths = data
      .filter((t: Task) => t.file_path)
      .map((t: Task) => t.file_path as string);

    if (paths.length === 0) {
      setFileUrls({});
      return;
    }

    const { data: signed, error: signedError } = await supabase.storage
      .from(BUCKET)
      .createSignedUrls(paths, 3600);

    if (signedError) {
      console.error("Error creating signed URLs:", signedError.message);
      return;
    }

    const urlMap: Record<string, string> = {};
    signed.forEach((item) => {
      if (item.path && item.signedUrl) urlMap[item.path] = item.signedUrl;
    });
    setFileUrls(urlMap);
  };

  useEffect(() => {
    if (session) fetchTasks();
    else {
      setTasks([]);
      setFileUrls({});
    }
  }, [session]);

  useEffect(() => {
    if (!session) return;

    const channel = supabase
      .channel("tasks-changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "tasks" },
        (payload) => {
          console.log("Realtime event:", payload.eventType, payload);
          fetchTasks();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [session]);

  const deleteTask = async (task: Task) => {
    const { error } = await supabase.from("tasks").delete().eq("id", task.id);

    if (error) {
      console.error("Error deleting task:", error.message);
      return;
    }

    if (task.file_path) {
      const { error: removeError } = await supabase.storage
        .from(BUCKET)
        .remove([task.file_path]);
      if (removeError) {
        console.error("Error removing file:", removeError.message);
      }
    }
  };

  const updateTask = async (id: number) => {
    const { error } = await supabase
      .from("tasks")
      .update({ description: newDescription })
      .eq("id", id);

    if (error) {
      console.error("Error updating task:", error.message);
      return;
    }
    setNewDescription("");
    setEditingId(null);
  };

  const startEditing = (task: Task) => {
    setEditingId(task.id);
    setNewDescription(task.description);
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!session) return;
    setAdding(true);

    try {
      let filePath: string | null = null;

      if (file) {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        filePath = `${session.user.id}/${Date.now()}-${safeName}`;

        const { error: uploadError } = await supabase.storage
          .from(BUCKET)
          .upload(filePath, file);

        if (uploadError) {
          console.error("Error uploading file:", uploadError.message);
          return;
        }
      }

      const { error } = await supabase
        .from("tasks")
        .insert({ ...newTask, file_path: filePath })
        .single();

      if (error) {
        console.error("Error adding task:", error.message);
        if (filePath) await supabase.storage.from(BUCKET).remove([filePath]);
        return;
      }

      setNewTask({ title: "", description: "" });
      setFile(null);
      setFileInputKey((k) => k + 1);
    } finally {
      setAdding(false);
    }
  };

  // ---- style helpers ----
  const fieldStyle = (name: string): CSSProperties => ({
    width: "100%",
    boxSizing: "border-box",
    padding: "0.7rem 0.9rem",
    marginBottom: "0.75rem",
    fontSize: "1rem", // 16px stops iPhones zooming in on focus
    fontFamily: "inherit",
    color: c.text,
    background: "#fff",
    border: `1px solid ${focused === name ? c.primary : c.border}`,
    borderRadius: "10px",
    outline: "none",
    boxShadow: focused === name ? `0 0 0 3px ${c.primarySoft}` : "none",
    transition: "border-color 0.15s ease, box-shadow 0.15s ease",
  });

  const buttonStyle = (
    name: string,
    kind: "primary" | "ghost" | "danger",
    disabled = false
  ): CSSProperties => {
    const isHover = hovered === name;
    const base: CSSProperties = {
      padding: isMobile ? "0.75rem 1.1rem" : "0.55rem 1.1rem", // bigger tap target on phones
      borderRadius: "10px",
      fontSize: "0.9rem",
      fontWeight: 600,
      fontFamily: "inherit",
      border: "1px solid transparent",
      cursor: disabled ? "not-allowed" : "pointer",
      opacity: disabled ? 0.6 : 1,
      transition: "background 0.15s ease",
    };
    if (kind === "primary") {
      return {
        ...base,
        color: "#fff",
        background: isHover ? c.primaryHover : c.primary,
        boxShadow: "0 4px 12px rgba(91, 91, 240, 0.25)",
      };
    }
    if (kind === "danger") {
      return {
        ...base,
        color: c.danger,
        background: isHover ? c.dangerHover : c.dangerSoft,
      };
    }
    return {
      ...base,
      color: c.text,
      background: isHover ? "#f0f1fa" : "#fff",
      border: `1px solid ${c.border}`,
    };
  };

  if (!session) return <Auth />;

  const email = session.user.email ?? "";
  const stretch: CSSProperties = isMobile ? { flex: 1 } : {}; // buttons share the row on phones

  return (
    <div
      style={{
        minHeight: "100dvh",
        background: c.bg,
        color: c.text,
        fontFamily: `-apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`,
      }}
    >
      {/* Header */}
      <header
        style={{
          background: c.card,
          borderBottom: `1px solid ${c.border}`,
          position: "sticky",
          top: 0,
          zIndex: 10,
        }}
      >
        <div
          style={{
            maxWidth: "720px",
            margin: "0 auto",
            padding: "0.75rem 1rem",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "0.75rem",
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
            <div
              style={{
                width: "32px",
                height: "32px",
                borderRadius: "9px",
                background: c.primary,
                color: "#fff",
                fontWeight: 700,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              ✓
            </div>
            <span style={{ fontWeight: 700, fontSize: "1.1rem" }}>TaskFlow</span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
            <div
              style={{
                width: "32px",
                height: "32px",
                borderRadius: "50%",
                background: c.primarySoft,
                color: c.primary,
                fontWeight: 700,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {email.charAt(0).toUpperCase()}
            </div>
            {!isMobile && (
              <span
                style={{
                  fontSize: "0.85rem",
                  color: c.muted,
                  maxWidth: "180px",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {email}
              </span>
            )}
            <button
              onClick={() => supabase.auth.signOut()}
              onMouseEnter={() => setHovered("signout")}
              onMouseLeave={() => setHovered(null)}
              style={buttonStyle("signout", "ghost")}
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main
        style={{
          maxWidth: "720px",
          margin: "0 auto",
          padding: isMobile ? "1rem 0.75rem 2rem" : "1.5rem 1rem 3rem",
        }}
      >
        {/* New task card */}
        <section
          style={{
            background: c.card,
            border: `1px solid ${c.border}`,
            borderRadius: "16px",
            padding: isMobile ? "1rem" : "1.25rem",
            boxShadow: "0 6px 20px rgba(31, 35, 64, 0.05)",
          }}
        >
          <h3 style={{ margin: "0 0 1rem", fontSize: "1.05rem" }}>New task</h3>

          <form onSubmit={handleSubmit}>
            <input
              type="text"
              placeholder="Task title"
              value={newTask.title}
              required
              onFocus={() => setFocused("title")}
              onBlur={() => setFocused(null)}
              onChange={(e) =>
                setNewTask((prev) => ({ ...prev, title: e.target.value }))
              }
              style={fieldStyle("title")}
            />
            <textarea
              placeholder="What needs to be done?"
              value={newTask.description}
              onFocus={() => setFocused("description")}
              onBlur={() => setFocused(null)}
              onChange={(e) =>
                setNewTask((prev) => ({ ...prev, description: e.target.value }))
              }
              style={{ ...fieldStyle("description"), minHeight: "90px", resize: "vertical" }}
            />

            <label
              htmlFor="task-file"
              style={{
                display: "block",
                padding: "0.8rem",
                marginBottom: "1rem",
                textAlign: "center",
                border: `2px dashed ${c.border}`,
                borderRadius: "10px",
                color: c.muted,
                fontSize: "0.9rem",
                cursor: "pointer",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {file ? `📎 ${file.name}` : "📷 Click to attach an image"}
            </label>
            <input
              id="task-file"
              key={fileInputKey}
              type="file"
              accept="image/*"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              style={{ display: "none" }}
            />

            <div style={{ textAlign: isMobile ? "center" : "right" }}>
              <button
                type="submit"
                disabled={adding}
                onMouseEnter={() => setHovered("add")}
                onMouseLeave={() => setHovered(null)}
                style={{
                  ...buttonStyle("add", "primary", adding),
                  width: isMobile ? "100%" : "auto",
                }}
              >
                {adding ? "Adding..." : "Add task"}
              </button>
            </div>
          </form>
        </section>

        {/* List header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "0.6rem",
            margin: "2rem 0 0.9rem",
          }}
        >
          <h3 style={{ margin: 0, fontSize: "1.1rem" }}>Your tasks</h3>
          <span
            style={{
              background: c.primarySoft,
              color: c.primary,
              fontWeight: 700,
              fontSize: "0.8rem",
              padding: "0.15rem 0.6rem",
              borderRadius: "999px",
            }}
          >
            {tasks.length}
          </span>
        </div>

        {/* Empty state or list */}
        {tasks.length === 0 ? (
          <div
            style={{
              textAlign: "center",
              padding: "2.5rem 1rem",
              color: c.muted,
              background: c.card,
              border: `2px dashed ${c.border}`,
              borderRadius: "16px",
            }}
          >
            <div style={{ fontSize: "2rem" }}>📝</div>
            <p style={{ margin: "0.5rem 0 0" }}>No tasks yet. Add your first one above.</p>
          </div>
        ) : (
          <ul
            style={{
              listStyle: "none",
              padding: 0,
              margin: 0,
              display: "flex",
              flexDirection: "column",
              gap: "0.9rem",
            }}
          >
            {tasks.map((task) => (
              <li
                key={task.id}
                style={{
                  background: c.card,
                  border: `1px solid ${c.border}`,
                  borderRadius: "16px",
                  padding: isMobile ? "1rem" : "1.1rem 1.25rem",
                  boxShadow: "0 4px 14px rgba(31, 35, 64, 0.04)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "baseline",
                    flexWrap: "wrap",
                    gap: "0.25rem 0.75rem",
                  }}
                >
                  <h4
                    style={{
                      margin: 0,
                      fontSize: "1.05rem",
                      overflowWrap: "anywhere",
                    }}
                  >
                    {task.title}
                  </h4>
                  <span style={{ fontSize: "0.78rem", color: c.muted, whiteSpace: "nowrap" }}>
                    {new Date(task.created_at).toLocaleDateString(undefined, {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </span>
                </div>

                {task.description && (
                  <p
                    style={{
                      margin: "0.5rem 0 0.9rem",
                      color: c.muted,
                      lineHeight: 1.5,
                      fontSize: "0.93rem",
                      whiteSpace: "pre-wrap",
                      overflowWrap: "anywhere",
                    }}
                  >
                    {task.description}
                  </p>
                )}

                {task.file_path && fileUrls[task.file_path] && (
                  <img
                    src={fileUrls[task.file_path]}
                    alt={task.title}
                    style={{
                      display: "block",
                      maxWidth: "100%",
                      maxHeight: "320px",
                      objectFit: "cover",
                      borderRadius: "12px",
                      margin: "0.5rem 0 0.9rem",
                    }}
                  />
                )}

                {editingId === task.id ? (
                  <div>
                    <textarea
                      value={newDescription}
                      onFocus={() => setFocused(`edit-${task.id}`)}
                      onBlur={() => setFocused(null)}
                      onChange={(e) => setNewDescription(e.target.value)}
                      style={{
                        ...fieldStyle(`edit-${task.id}`),
                        minHeight: "80px",
                        resize: "vertical",
                      }}
                    />
                    <div style={{ display: "flex", gap: "0.5rem" }}>
                      <button
                        onClick={() => updateTask(task.id)}
                        onMouseEnter={() => setHovered(`save-${task.id}`)}
                        onMouseLeave={() => setHovered(null)}
                        style={{ ...buttonStyle(`save-${task.id}`, "primary"), ...stretch }}
                      >
                        Save
                      </button>
                      <button
                        onClick={() => setEditingId(null)}
                        onMouseEnter={() => setHovered(`cancel-${task.id}`)}
                        onMouseLeave={() => setHovered(null)}
                        style={{ ...buttonStyle(`cancel-${task.id}`, "ghost"), ...stretch }}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div style={{ display: "flex", gap: "0.5rem" }}>
                    <button
                      onClick={() => startEditing(task)}
                      onMouseEnter={() => setHovered(`edit-btn-${task.id}`)}
                      onMouseLeave={() => setHovered(null)}
                      style={{ ...buttonStyle(`edit-btn-${task.id}`, "ghost"), ...stretch }}
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => deleteTask(task)}
                      onMouseEnter={() => setHovered(`del-${task.id}`)}
                      onMouseLeave={() => setHovered(null)}
                      style={{ ...buttonStyle(`del-${task.id}`, "danger"), ...stretch }}
                    >
                      Delete
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}