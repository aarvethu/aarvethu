@flow:ADM-CATEGORY-EDIT @role:admin @ui-verified
Feature: Edit a college category
  As a Super Admin I want to edit a category so that its name, icon, colour or order stays correct.

  Background:
    Given I am signed in as a Super Admin and I open the "Categories" tab of the Admin console

  Scenario: Admin edits a category
    When I choose "Edit" on a category
    Then I see its details filled in the form
    When I make a change and choose "Save changes"
    Then the list shows the updated category

  Scenario: Admin hides a category
    When I untick "Active (visible in pickers, landing and search)"
    And I choose "Save changes"
    Then the category shows as "Inactive"

  Scenario: Saving fails
    Given the change cannot be saved
    Then I see "Could not save category."
    And the category stays as it was
