@flow:PUB-HOME-SEARCH @role:public @ui-verified
Feature: Search colleges from the landing page
  As a visitor I want to search from the landing page so that I can reach matching colleges quickly.

  Background:
    Given I am signed out and I open the landing page

  Scenario: Visitor searches by keyword
    When I type "engineering" in the "Search colleges, courses, cities…" box
    And I press Enter or choose "Search"
    Then the search results page opens for "engineering"
    And I see the matching colleges listed

  Scenario: Visitor narrows the search by state
    When I choose a state from the "Filter by state" selector, such as "Karnataka"
    Then the search results page opens already filtered to Karnataka
    And the state appears as an active filter

  Scenario: Visitor searches with nothing typed
    When I choose "Search" without typing a keyword and leave the selector on "All India"
    Then the search results page opens showing all available colleges
    And no keyword filter is applied
