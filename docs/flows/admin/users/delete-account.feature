@flow:ADM-USER-DELETE @role:admin @ui-verified
Feature: Delete a staff account
  As a Super Admin I want to delete a staff account that is no longer needed.

  Background:
    Given I am signed in as a Super Admin and I open the "Staff" tab of the Admin console

  Scenario: Admin deletes an account
    When I choose "Delete" on a staff account and confirm
    Then the account is removed from "Staff accounts"

  Scenario: Deletion fails
    Given the account cannot be deleted
    Then I see the reason in a message
    And the account stays in the list
