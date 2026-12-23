@flow:SUP-QUESTIONS-RESOLVE @role:support @ui-verified
Feature: Mark a support ticket resolved
  As a support user I want to reply and resolve a ticket so that the student knows their issue is handled.

  Background:
    Given I am signed in as a support user and I open the "Questions" tab of the support console

  Scenario: Support user replies and resolves a ticket
    When I open a ticket and write a reply
    And I mark the ticket resolved
    Then the ticket shows as resolved
    And the student sees the reply in "AARVETHU Support"

  Scenario: Support user sends an empty reply
    When I try to save an empty reply
    Then nothing is saved
    And the ticket stays as it was

  Scenario: Saving fails
    Given the change cannot be saved
    Then I see the reason in a message
    And the ticket stays open
