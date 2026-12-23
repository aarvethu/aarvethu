@flow:STU-APPS-VIEW @role:student @ui-verified
Feature: View the application tracker
  As a student I want to see every application and its status so that I know where each one stands.

  Background:
    Given I am signed in as a student and I open the "My Applications" page

  Scenario: Student sees the list
    Then I see "Track your progress" and "All your applications in one place."
    And I see each application card with its college, course, status, fee and timeline
    And I see the controls "Application status", "Search applications…" and "Sort by"
    And I see the summary counters at the top

  Scenario: Student filters and sorts
    When I choose "Application status" and pick a status
    Then only applications with that status are listed
    And when I type in "Search applications…" the list narrows to matching colleges
    And "Sort by" offers "Sort by: Latest", "Sort by: Oldest" and "Sort by: College A–Z"

  Scenario: Student has applied to nothing
    Given I have no applications
    Then I see "No applications yet"
    And I see "Start with Explore colleges."

  Scenario: Student sees reminders at the top
    Then I see "Offer confirmed" with "Dismiss" when an offer is confirmed
    And I see "Ready to pay" or "Application ready" with "Pay the mock fee to confirm your seat." when a payment is due
    And choosing the reminder takes me to that application

  Scenario: Visitor who is not a student
    Given I am signed out
    When I open the "My Applications" page
    Then I am asked to sign in as a student
