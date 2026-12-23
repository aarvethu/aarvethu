@flow:PUB-SEARCH-VIEW @role:public @ui-verified
Feature: View college search results
  As a visitor I want to see the list of matching colleges so that I can compare and shortlist them.

  Background:
    Given I am signed out and I open the "Search" results page

  Scenario: Visitor sees results
    When the results load
    Then I see the number of "colleges found"
    And I see college cards with their "100% Verified" badge where shown
    And I see the "Sort by" control with "Relevance", "Rating", "Fees low→high", "Fees high→low", "Placement %" and "AARVETHU Score"
    And I see the links to switch between "Grid view" and "List view"
    And I see "Previous" and "Next" page controls when there are more results

  Scenario: No colleges match
    Given no college matches the current search
    When the page loads
    Then I see "No colleges match these filters" with "Try adjusting or clearing your filters."

  Scenario: Results cannot load
    Given the college list fails to load
    When the page loads
    Then I see "Unable to load colleges" with "Please try again later."
