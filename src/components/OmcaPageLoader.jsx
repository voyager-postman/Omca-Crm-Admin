import React from "react";
import omcaLogo from "../img/logo-web-large2.png";

export default function OmcaPageLoader({ inLayout = false }) {
  return (
    <div
      className={
        inLayout
          ? "page-wrapper omca-page-loader-wrap is-in-layout"
          : "omca-page-loader-wrap is-fullscreen"
      }
      role="status"
      aria-live="polite"
    >
      <div className="omca-page-loader-card">
        <img
          src={omcaLogo}
          alt="OMCA CRM"
          className="omca-page-loader-logo"
        />
        <p className="omca-page-loader-subtitle">
          Loading workspace, please wait…
        </p>
        <div className="omca-page-loader-bar">
          <div className="omca-page-loader-bar-fill" />
        </div>
      </div>
    </div>
  );
}
