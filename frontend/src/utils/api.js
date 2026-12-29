import axios from "axios";
import { navigate } from "gatsby";

// API base URL is set per-environment via Gatsby env files:
//   .env.development  →  http://localhost:3001   (used by: npm start / gatsby develop)
//   .env.production   →  https://wil-backend.lakkaru.com  (used by: npm run build)
//   .env              →  https://wil-backend.lakkaru.com  (fallback)
const getBaseURL = () => {
  const envUrl = process.env.GATSBY_API_BASE_URL;
  if (envUrl) {
    return envUrl.endsWith('/') ? envUrl : `${envUrl}/`;
  }
  // If GATSBY_API_BASE_URL is somehow missing, log a clear error
  if (typeof window !== "undefined") {
    console.error('[API] ❌ GATSBY_API_BASE_URL is not set! Check .env.development or .env.production');
  }
  return '/'; // safe no-op fallback; requests will fail visibly rather than silently hitting wrong backend
};

const api = axios.create({
  baseURL: getBaseURL(),
});


// Add an interceptor to include the token and ensure correct baseURL in requests
api.interceptors.request.use((config) => {
  config.baseURL = getBaseURL();
  const token = localStorage.getItem("authToken");
  if (token) {
    config.headers["Authorization"] = `Bearer ${token}`;
  }
  return config;
});

let isShowingSessionExpiredNotice = false;

// Add response interceptor to handle authentication errors
api.interceptors.response.use(
  (response) => {
    return response;
  },
  (error) => {
    // Check if it's an authentication error
    if (error.response && error.response.status === 401) {
      const hadAuthHeader = Boolean(
        error.config?.headers?.Authorization || error.config?.headers?.authorization
      );
      const hasStoredToken =
        typeof window !== "undefined" && Boolean(localStorage.getItem("authToken"));
      const isOnLoginPage =
        typeof window !== "undefined" && window.location.pathname.startsWith("/login");

      // Only treat as an expired session if a logged-in request failed while not manually logging out
      if (hadAuthHeader && hasStoredToken && !isOnLoginPage) {
        // 401 means token expired or invalid - logout and redirect
        localStorage.removeItem("authToken");

        // Dispatch logout event to clear component states
        window.dispatchEvent(new CustomEvent('userLoggedOut'));

        if (!isShowingSessionExpiredNotice) {
          isShowingSessionExpiredNotice = true;

          // Show a brief message before redirecting
          const notification = document.createElement("div");
          notification.innerHTML = "ඔබගේ ප්‍රවේශ කාලය අවසන් වී ඇත. ප්‍රවේශ පිටුවට හරවා යමින්...";
          notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background-color: #ff9800;
            color: white;
            padding: 16px;
            border-radius: 8px;
            font-family: Arial, sans-serif;
            font-size: 14px;
            z-index: 10000;
            box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
            max-width: 300px;
          `;
          document.body.appendChild(notification);

          // Redirect after a short delay
          setTimeout(() => {
            if (notification.parentNode) {
              notification.parentNode.removeChild(notification);
            }
            isShowingSessionExpiredNotice = false;
            navigate("/login/user-login");
          }, 2000);
        }
      }
    } else if (error.response && error.response.status === 403) {
      // 403 means user is authenticated but doesn't have permission
      // Don't logout, just show the error message
      console.log("Access denied - insufficient permissions");
      // The error will be handled by the calling component
    }
    
    return Promise.reject(error);
  }
);

export default api;
