import { useEffect, useState } from "react";
import { getNotifications } from "../api/notificationApi";

function useNotifications(filter) {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchNotifications();
  }, [filter]);

  async function fetchNotifications() {
    setLoading(true);

    try {
      const data = await getNotifications(1, 10, filter);
      setNotifications(data.data);
      setError("");
    } catch (err) {
      setError("Unable to fetch notifications");
    }

    setLoading(false);
  }

  return {
    notifications,
    loading,
    error,
  };
}

export default useNotifications;