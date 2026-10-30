import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import "../../styles/auth.css";
import api from "../../services/api";

function ChangePassword() {

    const navigate = useNavigate();

    const [password, setPassword] =
        useState("");

    const [confirmPassword,
        setConfirmPassword] =
        useState("");

    const [loading,
        setLoading] =
        useState(false);

    useEffect(() => {

        const tempToken =
            localStorage.getItem(
                "tempToken"
            );

        if (!tempToken) {
            navigate("/");
        }

    }, [navigate]);

    const handleSubmit =
        async (event) => {

            event.preventDefault();

            if (
                password !== confirmPassword
            ) {

                alert(
                    "Passwords do not match."
                );

                return;
            }

            try {

                setLoading(true);

                const tempToken =
                    localStorage.getItem(
                        "tempToken"
                    );

                await api.post(
                    "/api/auth/change-password",
                    {
                        tempToken,
                        newPassword:
                            password,
                    }
                );

                localStorage.removeItem(
                    "tempToken"
                );

                alert(
                    "Password updated successfully. Please log in again."
                );

                navigate("/");

            } catch (error) {

                console.error(error);

                alert(
                    error?.response?.data?.message ||
                    "Password change failed."
                );

            } finally {

                setLoading(false);

            }

        };

    return (
        <div className="auth-page">

            <div className="auth-card">

                <h1 className="auth-title">
                    Change Password
                </h1>

                <p className="auth-subtitle">
                    You must create a new password before accessing ScheduleSight.
                </p>

                <form onSubmit={handleSubmit}>

                    <div className="auth-field">

                        <label>
                            New Password
                        </label>

                        <input
                            className="auth-input"
                            type="password"
                            value={password}
                            onChange={(e) =>
                                setPassword(
                                    e.target.value
                                )
                            }
                            required
                        />

                    </div>

                    <div className="auth-field">

                        <label>
                            Confirm Password
                        </label>

                        <input
                            className="auth-input"
                            type="password"
                            value={
                                confirmPassword
                            }
                            onChange={(e) =>
                                setConfirmPassword(
                                    e.target.value
                                )
                            }
                            required
                        />

                    </div>

                    <button
                        className="auth-button"
                        type="submit"
                        disabled={loading}
                    >

                        {
                            loading
                                ? "Updating..."
                                : "Change Password"
                        }

                    </button>

                </form>

            </div>

        </div>
    );
}

export default ChangePassword;