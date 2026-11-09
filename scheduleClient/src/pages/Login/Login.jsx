import { useState } from "react";
import "../../styles/auth.css";
import { useNavigate } from "react-router-dom";
import api from "../../services/api";
import useAuthStore from "../../store/authStore";
import { homePathFor } from "../../utils/roles";

function Login() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();

    const login = useAuthStore(
        (state) => state.login
    );
    const handleSubmit = async (event) => {
        event.preventDefault();
        if (loading) return;
        try {
            setLoading(true);
            const response = await api.post(
                "/auth/login",
                {
                    identifier: email,
                    password,
                }
            );
            
            const { token, account } = response.data;
            login(account, token);

            // workers land on "My Shifts" and managers/admins on "Workers"
            navigate(homePathFor(account.accountType), { replace: true });
        } catch (error) {
            console.error(error);

            alert("Invalid username or password");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="auth-page">
            <div className="auth-card">

                <h1 className="auth-title">
                    ScheduleSight
                </h1>

                <p className="auth-subtitle">
                    Log in to view your schedule
                </p>

                <form onSubmit={handleSubmit}>

                    <div className="auth-field">
                        <label>Email</label>

                        <input
                            className="auth-input"
                            type="text"
                            placeholder="you@organization.com"
                            value={email}
                            onChange={(e) =>
                                setEmail(e.target.value)
                            }
                            required
                        />
                    </div>

                    <div className="auth-field">
                        <label>Password</label>

                        <input
                            className="auth-input"
                            type="password"
                            placeholder="********"
                            value={password}
                            onChange={(e) =>
                                setPassword(e.target.value)
                            }
                            required
                        />
                    </div>

                    <button
                        className="auth-button"
                        type="submit"
                        disabled={loading}
                    >
                        {loading ? "Signing In..." : "Log In"}
                    </button>

                </form>

                <p className="auth-note">
                    Accounts are created by a manager.
                </p>

            </div>
        </div>
    );
import { toast } from "react-toastify";
function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const login = useAuthStore((state) => state.login);
  const handleSubmit = async (event) => {
    event.preventDefault();
    if (loading) return;
    try {
      setLoading(true);
      const response = await api.post("api/auth/login", {
        identifier: email,
        password,
      });

      if (response.data.mustChangePassword) {
        localStorage.setItem("tempToken", response.data.tempToken);

        navigate("/change-password");
      } else {
        localStorage.setItem("authToken", response.data.token);
        navigate("/workstations");
      }
    } catch (error) {
      console.error(error);

      toast.error("Invalid username or password");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1 className="auth-title">ScheduleSight</h1>

        <p className="auth-subtitle">Log in to view your schedule</p>

        <form onSubmit={handleSubmit}>
          <div className="auth-field">
            <label>Email</label>

            <input
              className="auth-input"
              type="text"
              placeholder="you@organization.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="auth-field">
            <label>Password</label>

            <input
              className="auth-input"
              type="password"
              placeholder="********"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <button className="auth-button" type="submit" disabled={loading}>
            {loading ? "Signing In..." : "Log In"}
          </button>
        </form>

        <p className="auth-note">Accounts are created by a manager.</p>
      </div>
    </div>
  );
}

export default Login;
