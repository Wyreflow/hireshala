import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import NotificationDrawer from "./NotificationDrawer";

describe("NotificationDrawer", () => {
  it("renders no more than the five newest notifications without the student profile pill", async () => {
    const fetchProfileFn = vi.fn().mockResolvedValue({
      success: true,
      data: { data: { firstName: "Abhishek" } },
    });
    const fetchNotificationsFn = vi.fn().mockResolvedValue({
      success: true,
      data: {
        data: {
          notifications: Array.from({ length: 6 }, (_, index) => ({
            _id: String(index + 1).padStart(24, "0"),
            title: `Student notification ${index + 1}`,
            message: "Notification message",
            type: "WELCOME",
            isRead: false,
            createdAt: new Date().toISOString(),
          })),
          pagination: { total: 6 },
        },
      },
    });

    render(
      <MemoryRouter>
        <NotificationDrawer
          isOpen
          fetchNotificationsFn={fetchNotificationsFn}
          fetchUnreadCountFn={async () => ({
            success: true,
            data: { data: { unreadCount: 6 } },
          })}
          fetchProfileFn={fetchProfileFn}
        />
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(screen.getByText("Student notification 5")).toBeInTheDocument(),
    );
    expect(screen.getByText("Student notification 1")).toBeInTheDocument();
    expect(screen.queryByText("Student notification 6")).not.toBeInTheDocument();
    expect(screen.getByText("Notifications")).toBeInTheDocument();
    expect(screen.queryByText("Abhishek")).not.toBeInTheDocument();
    expect(screen.queryByText("Loading...")).not.toBeInTheDocument();
    expect(fetchProfileFn).not.toHaveBeenCalled();
  });
});
