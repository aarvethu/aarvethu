@flow:STU-PASSPORT-TRACKER @role:student @ui-verified
Feature: Open an application timeline from the passport
  As a student I want to expand an application timeline so that I can see every step it went through.

  Background:
    Given I am signed in as a student and I open the "Admission Passport" page

  Scenario: Student opens a timeline
    When I choose "Timeline" next to an application under "Applications"
    Then the steps of that application are shown in order from the earliest to the latest
    And the button changes to "Hide timeline"

  Scenario: Student hides the timeline
    When I choose "Hide timeline"
    Then the steps are hidden again

  Scenario: Student opens the full tracker
    When I choose "Open tracker"
    Then the "My Applications" page opens
    And when I have no applications the passport shows "No applications yet."
