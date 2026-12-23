@flow:PUB-COL-PROFILE-GUIDANCE @role:public @ui-verified
Feature: Ask for free guidance about a college
  As a visitor I want to request free guidance from a guide about a college so that I can make an informed choice.

  Background:
    Given I am signed out and I open a college profile from the search results

  Scenario: Visitor asks for guidance from the profile
    When I choose "Get Free Guidance"
    Then the guides page opens focused on this college
    And I can see the available guides for the college

  Scenario: College is an information listing
    Given the college is an "AARVETHU Information Listing"
    Then the profile offers "Get Free Guidance" instead of an online application
    And choosing it still opens the guides page focused on this college

  Scenario: Signed-in student follows the same action
    Given I am signed in as a student
    When I choose the "Get Free Guidance" button in the profile sidebar
    Then the guides page opens for this college
