@flow:ADM-CATEGORY-ADD @role:admin @ui-verified
Feature: Add a college category
  As a Super Admin I want to add a college category so that colleges can be classified under it.

  Background:
    Given I am signed in as a Super Admin and I open the "Categories" tab of the Admin console

  Scenario: Admin adds a category
    When I choose "Add category"
    Then I fill "Category", "Slug", "Category icon", "Color (optional)" and "Order"
    And I keep "Active (visible in pickers, landing and search)" ticked
    When I choose "Create category"
    Then the category appears in the list as "Active"

  Scenario: Admin cancels
    When I choose "Cancel"
    Then the form closes without saving

  Scenario: Required details are missing
    When I leave the name or slug empty
    Then "Create category" cannot be used
    And nothing is saved

  Scenario: Saving fails
    Given the category cannot be saved
    Then I see "Could not save category."
    And my form values stay filled
