@flow:STU-TICKET-VIEW @role:student @ui-verified
Feature: View support tickets and replies
  As a student I want to see my tickets and the replies so that I can follow up.

  Background:
    Given I am signed in as a student and I have at least one support ticket

  Scenario: Student sees tickets and replies
    Then the "AARVETHU Support" page lists my tickets newest first
    And each ticket shows its subject, category, date and status
    And opening a ticket shows the conversation with AARVETHU's replies

  Scenario: Student has no tickets
    Given I have no support tickets
    Then I see "You have no support tickets yet."
    And I can start a "New support ticket"

  Scenario: Visitor who is not a student
    Given I am signed out
    When I open the support page
    Then I am asked to sign in as a student
