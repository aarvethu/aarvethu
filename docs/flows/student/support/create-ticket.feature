@flow:STU-TICKET-CREATE @role:student @ui-verified
Feature: Create a support ticket
  As a student I want to raise a support ticket so that the support team can help me.

  Background:
    Given I am signed in as a student and I open the "AARVETHU Support" page

  Scenario: Student raises a ticket
    Then I see "AARVETHU Support" and "Raise a support ticket and track AARVETHU's replies here."
    When I open "New support ticket"
    And I fill "Subject (1–200 characters)" and "Describe the issue (up to 4000 characters)"
    And I choose a category from "General", "Admissions", "Payments", "Colleges", "Guides" or "Technical"
    And I choose "Submit ticket"
    Then I see "Submitting…" while it sends
    And the ticket appears in my list with its subject, category and date

  Scenario: Student submits an empty ticket
    When I choose "Submit ticket" with an empty subject or description
    Then the "Submit ticket" button stays disabled
    And no ticket is created
    And if the server still refuses it I see "Could not create the support ticket."

  Scenario: Sending fails
    Given the ticket cannot be sent
    Then I see the reason in a message
    And my text stays in the form

  Scenario: Visitor who is not a student
    Given I am signed out
    When I open the support page
    Then I am asked to sign in as a student
