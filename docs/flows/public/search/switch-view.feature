@flow:PUB-SEARCH-VIEWMODE @role:public @ui-verified
Feature: Switch between grid and list view
  As a visitor I want to switch the results layout so that I can read them the way I prefer.

  Background:
    Given I am signed out and I open the "Search" results page

  Scenario: Visitor switches to list view
    When I choose "List view"
    Then the results are shown as rows instead of cards
    And "List view" is shown as selected

  Scenario: Visitor switches back to grid view
    When I choose "Grid view"
    Then the results are shown as cards again
    And "Grid view" is shown as selected alongside "List view"

  Scenario: Layout has no effect on results
    Given results are already shown
    When I switch the view
    Then the same colleges and the same "colleges found" count stay on the page
