import NotificationCard from "./NotificationCard";

function NotificationList({ notifications }) {
  if (notifications.length === 0) {
    return <h3>No Notifications Found</h3>;
  }

  return (
    <>
      {notifications.map((notification) => (
        <NotificationCard
          key={notification.id}
          notification={notification}
        />
      ))}
    </>
  );
}

export default NotificationList;