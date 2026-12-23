@flow:PUB-SEARCH-PAGE @role:public @ui-verified
Feature: Move between result pages
  As a visitor I want to move to the next or previous page of results so that I can see more colleges.

  Background:
    Given I am signed out and I open the "Search" results page and more results exist than fit on one page

  Scenario: Visitor moves to the next page
    When I choose "Next"
    Then the next set of colleges is shown
    And I can choose "Previous" to return

  Scenario: Visitor moves back to the previous page
    When I am on a later page and choose "Previous"
    Then the earlier set of colleges is shown

  Scenario: Only one page of results exists
    Given fewer colleges are found than fit on one page
    Then I do not see "Previous" or "Next"
