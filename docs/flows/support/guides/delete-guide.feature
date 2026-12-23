@flow:SUP-GUIDE-DELETE @role:support @ui-verified
Feature: Delete a guide
  As a support user I want to delete a guide account so that an account created in error or no longer allowed is removed.

  Background:
    Given I am signed in as a support user and I open the "Guides" tab of the support console

  Scenario: Support user deletes a guide
    When I choose the delete control on a guide
    Then I am asked to confirm
    When I confirm
    Then the guide is removed from the list

  Scenario: Support user cancels
    When I close the confirmation without confirming
    Then the guide stays in the list

  Scenario: Deleting fails
    Given the guide cannot be deleted
    Then I see the reason in a message
    And the guide stays in the list
