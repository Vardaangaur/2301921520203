import { useState } from "react";
import {
  Box,
  Container,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Tab,
  Tabs,
  Typography,
  CircularProgress,
  Alert,
} from "@mui/material";

import NotificationList from "../components/NotificationList";
import useNotifications from "../hooks/useNotifications";

function Home() {
  const [tab, setTab] = useState(0);
  const [filter, setFilter] = useState("All");

  const { notifications, loading, error } = useNotifications(filter);

  return (
    <Container maxWidth="md" sx={{ mt: 5 }}>
      <Typography variant="h4" fontWeight="bold" gutterBottom>
        Campus Notification System
      </Typography>

      <Tabs
        value={tab}
        onChange={(event, newValue) => setTab(newValue)}
        sx={{ mb: 3 }}
      >
        <Tab label="Notifications" />
        <Tab label="Priority Inbox" />
      </Tabs>

      {tab === 0 && (
        <>
          <Box sx={{ mb: 3 }}>
            <FormControl fullWidth>
              <InputLabel>Notification Type</InputLabel>

              <Select
                value={filter}
                label="Notification Type"
                onChange={(e) => setFilter(e.target.value)}
              >
                <MenuItem value="All">All</MenuItem>
                <MenuItem value="Placement">Placement</MenuItem>
                <MenuItem value="Result">Result</MenuItem>
                <MenuItem value="Event">Event</MenuItem>
              </Select>
            </FormControl>
          </Box>

          {loading && (
            <Box sx={{ display: "flex", justifyContent: "center", mt: 5 }}>
              <CircularProgress />
            </Box>
          )}

          {!loading && error && (
            <Alert severity="error">{error}</Alert>
          )}

          {!loading && !error && (
            <NotificationList notifications={notifications} />
          )}
        </>
      )}

      {tab === 1 && (
        <Box sx={{ mt: 3 }}>
          <Typography variant="h5" gutterBottom>
            Priority Inbox
          </Typography>

          <Typography color="text.secondary">
            Top 10 important unread notifications will appear here after we
            implement the priority algorithm.
          </Typography>
        </Box>
      )}
    </Container>
  );
}

export default Home;