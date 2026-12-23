@flow:STU-APPS-WITHDRAW @role:student @ui-verified
Feature: Withdraw an application and request a refund
  As a student I want to withdraw an application so that my fee is refunded as promised.

  Background:
    Given I am signed in as a student and I open the "My Applications" page

  Scenario: Student withdraws
    When I choose "More actions" and then "Withdraw & request refund"
    Then I see "Withdraw application?"
    And I see "Cannot be undone." and "60% application-fee refund"
    When I choose "Withdraw application"
    Then I see "Withdrawing…" while it saves
    And the application shows as withdrawn and the refund request is recorded

  Scenario: Student changes their mind
    When I see "Withdraw application?" and choose "Keep application"
    Then the dialog closes
    And the application stays as it was

  Scenario: Application cannot be withdrawn
    Given the application is already closed or confirmed
    Then "Withdraw & request refund" is not offered in "More actions"

  Scenario: Withdrawing fails
    Given the withdrawal cannot be saved
    Then I see the error message
    And the application stays active
