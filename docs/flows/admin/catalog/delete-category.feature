@flow:ADM-CATEGORY-DELETE @role:admin @ui-verified
Feature: Delete a college category
  As a Super Admin I want to delete a category that is no longer used so that the list stays clean.

  Background:
    Given I am signed in as a Super Admin and I open the "Categories" tab of the Admin console

  Scenario: Admin deletes a category
    When I choose "Delete" on a category
    Then the category is removed from the list
    And I see "Category deleted."

  Scenario: Deleting fails
    Given the category is still in use or cannot be deleted
    Then I see "Could not delete category."
    And the category stays in the list
