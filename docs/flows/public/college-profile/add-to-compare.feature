@flow:PUB-COL-PROFILE-COMPARE @role:public @ui-verified
Feature: Add a college to the comparison
  As a visitor I want to add a college to comparison so that I can weigh it against others.

  Background:
    Given I am signed out and I open a college profile from the search results

  Scenario: Signed-out visitor cannot add to comparison
    When I choose "Compare"
    Then the college is not added to a comparison while I am signed out
    And the button does not change to "Comparing"

  Scenario: Student adds a college
    Given I am signed in as a student
    When I choose "Compare"
    Then I see "Added to comparison."
    And the button changes to "Comparing"

  Scenario: Student reaches the comparison limit
    Given I already have five colleges in my comparison
    When I choose "Compare" on a sixth college
    Then I see "Up to 5 colleges can be compared."
    And the college is not added

  Scenario: Student removes a college
    When I choose "Comparing"
    Then I see "Removed from comparison."
    And the button changes back to "Compare"
