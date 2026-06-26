import {
  Card,
  CardContent,
  Chip,
  Typography,
} from "@mui/material";

function NotificationCard({ notification }) {
  return (
    <Card sx={{ mb: 2 }}>
      <CardContent>
        <Typography variant="h6">
          {notification.message}
        </Typography>

        <Chip
          label={notification.type}
          color={
            notification.type === "Placement"
              ? "success"
              : notification.type === "Result"
              ? "primary"
              : "warning"
          }
          sx={{ my: 1 }}
        />

        <Typography color="text.secondary">
          {notification.timestamp}
        </Typography>
      </CardContent>
    </Card>
  );
}

export default NotificationCard;