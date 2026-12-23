@flow:PUB-COL-PROFILE-APPLY @role:public @ui-verified
Feature: Start an application from a college profile
  As a student I want to start an application from a college profile so that I do not have to search for the college again.

  Background:
    Given I am signed out and I open a college profile from the search results

  Scenario: Signed-in student starts an application
    Given I am signed in as a student
    When I choose "Apply Now"
    Then the apply page opens with this college already chosen

  Scenario: Information listing has no online application
    Given the college is an "AARVETHU Information Listing"
    Then the profile does not show "Apply Now"
    And it shows "Get Free Guidance" instead

  Scenario: Signed-out visitor chooses apply
    Given I am signed out
    When I choose "Apply now"
    Then I am taken to the apply page
    And I am asked to sign in as a student before an application can be started
