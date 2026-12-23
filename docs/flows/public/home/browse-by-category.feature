@flow:PUB-HOME-CATEGORY @role:public @ui-verified
Feature: Browse colleges by category
  As a visitor I want to switch category tabs so that I can see popular colleges in one field.

  Background:
    Given I am signed out and I open the landing page

  Scenario: Visitor switches category tab
    When I choose a category tab under "Filter colleges by category"
    Then the "Popular Colleges" list refreshes to that category
    And the chosen tab is shown as selected

  Scenario: Category has no colleges yet
    Given a category has no verified colleges
    When I choose that category tab
    Then I see "No verified" with the category name and "colleges yet"
    And I see "Try another category — new colleges are added as they are verified."

  Scenario: Visitor opens a category from Explore by Category
    When I choose a category tile under "Explore by Category"
    Then the search results page opens already filtered to that category

  Scenario: Visitor returns to all colleges
    When I choose the "All" tab
    Then the list shows colleges from every category
    And "View all colleges →" opens the full search results page
