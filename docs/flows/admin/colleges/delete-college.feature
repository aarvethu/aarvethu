@flow:ADM-COLLEGE-DELETE @role:admin @ui-verified
Feature: Delete a college
  As a Super Admin I want to delete a college created in error so that it is removed from the directory.

  Background:
    Given I am signed in as a Super Admin and I open the "College Management" tab of the Admin console

  Scenario: Admin deletes a college
    When I choose "Delete" on a college
    Then I see "Delete college account"
    When I confirm, the college is removed from the list

  Scenario: Admin cancels the delete
    When I close the confirmation with "Cancel"
    Then the college stays in the list

  Scenario: Deleting fails
    Given the delete cannot be completed
    Then I see the reason in a message
    And the college stays
